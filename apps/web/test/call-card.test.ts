import { createHash } from "node:crypto";
import { join } from "node:path";
import { type ControlDb, openControlDb } from "@prepwon/db";
import { afterEach, describe, expect, it, vi } from "vitest";
import { startsIn } from "@/lib/call-card";
import { callFacts, callPeek } from "@/lib/server/call-card";
import { guestDomain, guestPicture } from "@/lib/server/guest-picture";
import { tempDir } from "./helpers";

const opened: ControlDb[] = [];
afterEach(() => {
  for (const db of opened.splice(0)) db.close();
});

async function orgDb() {
  const dir = tempDir();
  const control = openControlDb({ url: `file:${join(dir, "control.db")}`, dataDir: join(dir, "orgs") });
  opened.push(control);
  await control.migrate();
  const db = await control.openOrgDb((await control.createOrg({ name: "Acme Automation" })).id);
  for (const id of ["b1", "b2"]) await db.execute({ sql: "INSERT INTO bookings (id, created_at, payload) VALUES (?, 'x', '{}')", args: [id] });
  const run = (sql: string, args: (string | number | null)[] = []) => db.execute({ sql, args });
  return { db, run };
}

const owner = { userId: "boss", owner: true };
const rep = { userId: "rep", owner: false };

describe("what a call's card shows", () => {
  it("has nothing for a booking with no work on it yet", async () => {
    const { db } = await orgDb();
    expect((await callFacts(db, owner)).size).toBe(0);
    expect(await callPeek(db, "b1", owner)).toEqual({ questions: [], problems: [], practice: [], notes: null, followUp: null, crmNote: null });
    expect(await callPeek(db, "missing", owner)).toBeNull();
  });

  it("counts the report, and gathers the deal, newest notes, follow-up and CRM", async () => {
    const { db, run } = await orgDb();
    const content = JSON.stringify({ industry: "Roofing", focus: { lever: "conv" }, questions: [{ ask: "Q1" }, { ask: "Q2" }], problems: ["P1", "P2", "P3", "P4"].map((problem) => ({ problem })), company: { description: "Two crews." } });
    await run("INSERT INTO reports (id, booking_id, status, content, created_at, updated_at) VALUES ('r', 'b1', 'ready', ?, 'x', 'x')", [content]);
    await run("INSERT INTO deals (booking_id, stage, value, next_step, next_at, updated_by, created_at, updated_at) VALUES ('b1', 'won', 4500, 'Kickoff', '2027-01-05', 'rep', 'x', 'x')");
    for (const [id, status, at] of [["n2", "ready", "2026-02"], ["n1", "failed", "2026-01"]] as const)
      await run("INSERT INTO call_notes (id, source, booking_id, bot_id, status, notes, created_at, updated_at) VALUES (?, 'booking', 'b1', 'bot', ?, ?, ?, ?)", [id, status, status === "ready" ? JSON.stringify({ summary: "Good call.", nextSteps: [{ step: "Send it" }] }) : null, at, at]);
    await run("INSERT INTO follow_ups (booking_id, status, published_at, accepted_at, accepted_name, created_at, updated_at) VALUES ('b1', 'published', '2026-02', '2026-03', 'Lee', 'x', 'x')");
    for (const kind of ["open", "open", "accept"]) await run("INSERT INTO follow_up_events (booking_id, kind, at) VALUES ('b1', ?, '2026-02')", [kind]);
    await run("INSERT INTO crm_syncs (booking_id, status, note, created_at, updated_at) VALUES ('b1', 'failed', 'Not added.', 'x', 'x')");

    const facts = await callFacts(db, owner);
    expect(facts.get("b1")).toEqual({
      industry: "Roofing",
      about: "Two crews.",
      topProblems: ["P1", "P2", "P3"],
      start: "conv",
      questions: 2,
      problems: 4,
      practice: 0,
      deal: { stage: "won", value: 4500, nextStep: "Kickoff", nextAt: "2027-01-05" },
      notes: "ready",
      followUp: { shared: true, opens: 2, accepted: true, email: false },
      crm: "failed",
    });
    expect(facts.has("b2")).toBe(false);
    expect(await callPeek(db, "b1", owner)).toEqual({
      questions: ["Q1", "Q2"],
      problems: ["P1", "P2", "P3", "P4"],
      practice: [],
      notes: { summary: "Good call.", nextSteps: ["Send it"] },
      followUp: { sharedAt: "2026-02", opens: ["2026-02", "2026-02"], acceptedAt: "2026-03", acceptedName: "Lee", emailSubject: null },
      crmNote: "Not added.",
    });
  });

  it("shows a rep only their own practice calls, and an owner everyone's", async () => {
    const { db, run } = await orgDb();
    for (const [id, user, status] of [["p1", "rep", "done"], ["p2", "mate", "done"], ["p3", "rep", "waiting"]] as const)
      await run("INSERT INTO practice_calls (id, booking_id, user_id, status, owner, seconds, created_at) VALUES (?, 'b1', ?, ?, '{}', 60, '2026-01')", [id, user, status]);
    expect((await callFacts(db, rep)).get("b1")!.practice).toBe(1);
    expect((await callFacts(db, owner)).get("b1")!.practice).toBe(2);
    expect((await callPeek(db, "b1", rep))!.practice).toEqual([{ at: "2026-01", seconds: 60 }]);
    expect((await callPeek(db, "b1", owner))!.practice).toHaveLength(2);
  });

  it("says how far off the call is", () => {
    const now = Date.parse("2026-12-22T12:00:00Z");
    const at = (minutes: number) => startsIn(new Date(now + minutes * 60_000).toISOString(), now);
    expect([0, 1, 45, 180, 2880, -20].map(at)).toEqual(["Starts Now", "Starts In 1 Minute", "Starts In 45 Minutes", "Starts In 3 Hours", "Starts In 2 Days", "Started 20 Minutes Ago"]);
  });
});

describe("a guest's picture", () => {
  const guest = { email: "Dana@RidgeRoofing.example", website: "https://www.ridgeroofing.example/contact" };
  const png = () => new Response(new Uint8Array([1, 2, 3]), { headers: { "content-type": "image/png" } });
  const missing = () => new Response("no", { status: 404 });

  it("is the guest's own, asked for by a hash of their email", async () => {
    const ask = vi.fn(async () => png());
    expect((await guestPicture(guest, {}, ask as never))?.type).toBe("image/png");
    const hash = createHash("sha256").update("dana@ridgeroofing.example").digest("hex");
    expect(ask.mock.calls).toEqual([[`https://gravatar.com/avatar/${hash}?s=160&d=404`, expect.anything()]]);
  });

  it("falls back to the business's site icon, then to none", async () => {
    const icon = vi.fn(async (url: string) => (url.includes("gravatar") ? missing() : png()));
    expect(await guestPicture(guest, {}, icon as never)).not.toBeNull();
    expect(icon.mock.calls[1]![0]).toBe("https://www.google.com/s2/favicons?domain=ridgeroofing.example&sz=128");
    expect(await guestPicture(guest, {}, (async () => missing()) as never)).toBeNull();
    expect(await guestPicture(guest, {}, (async () => Promise.reject(new Error("down"))) as never)).toBeNull();
  });

  it("serves only pictures, and not huge ones", async () => {
    const as = (type: string, size = 3) => (async () => new Response(new Uint8Array(size), { headers: { "content-type": type } })) as never;
    expect(await guestPicture(guest, {}, as("text/html"))).toBeNull();
    expect(await guestPicture(guest, {}, as("image/svg+xml"))).toBeNull();
    expect(await guestPicture(guest, {}, as("image/png", 200_001))).toBeNull();
  });

  it("never takes a personal mail service for the guest's business", () => {
    expect(guestDomain(guest)).toBe("ridgeroofing.example");
    expect(guestDomain({ email: "lee@parkdental.example", website: "" })).toBe("parkdental.example");
    expect(guestDomain({ email: "dana@gmail.com", website: "" })).toBeNull();
  });
});
