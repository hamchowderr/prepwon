import { join } from "node:path";
import { type ControlDb, openControlDb } from "@prepwon/db";
import { afterEach, describe, expect, it } from "vitest";
import { callNotesFor, rerunCallReview } from "@/lib/server/call-notes";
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
    expect(await callNotesFor(db, "bk1")).toEqual({ status: "ready", error: null, typed: null, notes: NOTES, plan: null, followUp: "drafted", crm: "written", recorded: false, missed: false, lines: [], review: null });
    await db.execute("UPDATE call_notes SET missed = 1");
    expect(await callNotesFor(db, "bk1")).toMatchObject({ missed: true });
  });

  it("has how the plan sounded, from the live call", async () => {
    const db = await orgDb();
    const at = "2026-12-17T16:05:00Z";
    await db.execute({ sql: "INSERT INTO call_notes (id, source, booking_id, bot_id, status, created_at, updated_at) VALUES ('c1', 'booking', 'bk1', 'bot-1', 'ready', ?, ?)", args: [at, at] });
    await db.execute({ sql: "INSERT INTO bookings (id, created_at, payload) VALUES ('bk1', ?, '{}')", args: [at] });
    await db.execute({ sql: "INSERT INTO calls (id, booking_id, status, created_at) VALUES ('c1', 'bk1', 'scheduled', ?)", args: [at] });
    const heard = { rating: { score: 7, quote: "Probably a seven", at: 60 }, missing: { quote: "I want to know my crew will use it", at: 70 } };
    await db.execute({ sql: "INSERT INTO live_calls (id, source, state, created_at, updated_at) VALUES ('c1', 'booking', ?, ?, ?)", args: [JSON.stringify(heard), at, at] });
    expect((await callNotesFor(db, "bk1"))!.plan).toEqual(heard);
    await db.execute("UPDATE live_calls SET state = '{}'");
    expect((await callNotesFor(db, "bk1"))!.plan).toBeNull();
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
