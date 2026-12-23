import { join } from "node:path";
import { type ControlDb, openControlDb } from "@prepwon/db";
import { afterEach, describe, expect, it } from "vitest";
import { callNotesFor, noticesFor, rerunCallReview } from "@/lib/server/call-notes";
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
  const org = await control.createOrg({ name: "Acme Automation" });
  return control.openOrgDb(org.id);
}

const NOTES = {
  summary: "Dana wants every call answered.",
  goal: "Book more jobs.",
  problems: ["Calls go to voicemail."],
  agreed: [],
  nextSteps: [{ step: "Send the page", owner: "rep", when: null }],
  openQuestions: [],
};

describe("call notes", () => {
  it("has none before the recording is done, then reads what the server wrote", async () => {
    const db = await orgDb();
    expect(await callNotesFor(db, "bk1")).toBeNull();
    await db.execute({
      sql: "INSERT INTO call_notes (id, source, booking_id, bot_id, status, notes, follow_up, crm, created_at, updated_at) VALUES ('c1', 'booking', 'bk1', 'bot-1', 'ready', ?, 'drafted', 'written', ?, ?)",
      args: [JSON.stringify(NOTES), "2026-12-17T16:00:00Z", "2026-12-17T16:05:00Z"],
    });
    expect(await callNotesFor(db, "bk1")).toEqual({ status: "ready", error: null, typed: null, notes: NOTES, followUp: "drafted", crm: "written", recorded: false, lines: [], review: null });
  });

  it("reads the call's review, and counts one cut off while being written as failed", async () => {
    const db = await orgDb();
    const at = "2026-12-17T16:05:00Z";
    const content = { repPercent: 40, numbers: [], problems: [], nextStep: null };
    await db.execute({
      sql: "INSERT INTO call_notes (id, source, booking_id, bot_id, status, review_status, review, reviewed_at, created_at, updated_at) VALUES ('c1', 'booking', 'bk1', 'bot-1', 'ready', 'ready', ?, ?, ?, ?)",
      args: [JSON.stringify(content), at, at, at],
    });
    expect((await callNotesFor(db, "bk1"))!.review).toEqual({ status: "ready", content });
    await db.execute("UPDATE call_notes SET review_status = 'writing', review = NULL");
    expect((await callNotesFor(db, "bk1", Date.parse(at) + 60_000))!.review).toEqual({ status: "writing", content: null });
    expect((await callNotesFor(db, "bk1", Date.parse(at) + 121_000))!.review).toEqual({ status: "failed", content: null });
  });

  it("asks the server to write a review again, and says when it would not", async () => {
    const seen: string[] = [];
    const fetcher = (status: number) => (async (url: string | URL | Request, init?: RequestInit) => {
      seen.push(`${init?.method} ${url}`);
      return new Response(null, { status });
    }) as typeof fetch;
    const env = { PREPWON_API_URL: "http://api.test" };
    expect(await rerunCallReview("o1", "bk/1", "c=1", env, fetcher(202))).toBe(true);
    expect(await rerunCallReview("o1", "bk/1", "c=1", env, fetcher(409))).toBe(false);
    expect(seen[0]).toMatch(/^POST .*\/orgs\/o1\/bookings\/bk%2F1\/call-review$/);
  });
});

describe("notices", () => {
  it("shows a member their own and org-wide notices, newest first, and nobody else's", async () => {
    const db = await orgDb();
    const add = (id: string, userId: string | null, at: string) =>
      db.execute({ sql: "INSERT INTO notices (id, user_id, kind, text, link, created_at) VALUES (?, ?, 'notes_ready', ?, '/app/calls', ?)", args: [id, userId, `notice ${id}`, at] });
    await add("n1", null, "2026-12-17T10:00:00Z");
    await add("n2", "sam", "2026-12-17T11:00:00Z");
    await add("n3", "olive", "2026-12-17T12:00:00Z");
    expect((await noticesFor(db, "sam")).map((n) => n.id)).toEqual(["n2", "n1"]);
    expect((await noticesFor(db, "olive")).map((n) => n.id)).toEqual(["n3", "n1"]);
  });
});
