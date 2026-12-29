import { join } from "node:path";
import { type ControlDb, openControlDb } from "@prepwon/db";
import { afterEach, describe, expect, it } from "vitest";
import { countCalls } from "@prepwon/domain";
import { callOutcomes } from "@/lib/server/calls";
import { dealFor, listDeals, saveOutcome } from "@/lib/server/deals";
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
  const db = await control.openOrgDb(org.id);
  const book = async (id: string, name: string, report?: object) => {
    const startsAt = "2026-12-10T15:00:00Z";
    await db.execute({
      sql: "INSERT INTO bookings (id, created_at, payload, prospect_email, starts_at) VALUES (?, ?, ?, ?, ?)",
      args: [id, startsAt, JSON.stringify({ prospectName: name }), `${id}@prospect.example`, startsAt],
    });
    if (report)
      await db.execute({ sql: "INSERT INTO reports (id, booking_id, status, content, created_at, updated_at) VALUES (?, ?, 'ready', ?, 'x', 'x')", args: [`r-${id}`, id, JSON.stringify(report)] });
  };
  return { db, book };
}

const won = { stage: "won" as const, reason: "Saw the missed calls", nextStep: null, nextAt: null, value: 4500, monthly: 497 };

describe("deals", () => {
  it("refuses a booking that is not in the org", async () => {
    const { db } = await orgDb();
    expect(await saveOutcome(db, "missing", won, "u1")).toBe(false);
    expect(await listDeals(db)).toEqual([]);
  });

  it("saves an outcome with the report's playbook and replaces it on a second save", async () => {
    const { db, book } = await orgDb();
    await book("bk1", "Dana Ortiz", { company: { name: "Ridge Roofing Co" }, focus: { lever: "conv", playbook: "Roofing" } });
    const t1 = new Date("2026-12-11T10:00:00Z");
    const open = { stage: "open" as const, reason: null, nextStep: "Send the follow-up page", nextAt: "2026-12-12", value: null, monthly: null };
    expect(await saveOutcome(db, "bk1", open, "u1", t1)).toBe(true);
    expect(await dealFor(db, "bk1")).toMatchObject({ stage: "open", nextStep: "Send the follow-up page", nextAt: "2026-12-12", playbook: "Roofing", company: "Ridge Roofing Co", prospect: "Dana Ortiz" });

    await saveOutcome(db, "bk1", won, "u2", new Date("2026-12-14T10:00:00Z"));
    const deal = await dealFor(db, "bk1");
    expect(deal).toMatchObject({ ...won, playbook: "Roofing", updatedAt: "2026-12-14T10:00:00.000Z" });
    const row = (await db.execute("SELECT created_at, updated_by, lever FROM deals")).rows[0];
    expect(row).toMatchObject({ created_at: t1.toISOString(), updated_by: "u2", lever: "conv" });
  });

  it("lists deals last changed first, naming the prospect when there is no report", async () => {
    const { db, book } = await orgDb();
    await book("a", "Ann Able");
    await book("b", "Ben Best", { company: { name: "Best Dental" }, focus: null });
    await saveOutcome(db, "a", { ...won, stage: "lost", reason: "Price" }, "u1", new Date("2026-12-11T00:00:00Z"));
    await saveOutcome(db, "b", won, "u1", new Date("2026-12-12T00:00:00Z"));
    const deals = await listDeals(db);
    expect(deals.map((d) => [d.bookingId, d.company, d.stage, d.playbook])).toEqual([
      ["b", "Best Dental", "won", null],
      ["a", "Ann Able", "lost", null],
    ]);
  });
});

describe("calls from booked to won", () => {
  const now = new Date("2026-12-28T18:00:00Z");
  const since = new Date("2026-11-28T18:00:00Z");
  const said = (stage: "won" | "lost" | "no_show" | "not_fit") => ({ ...won, stage, value: null, monthly: null });

  /** Calls of two reps: u1's own calendar holds the first three, u2's the next, and none the last. */
  async function twoReps() {
    const { db } = await orgDb();
    const add = async (id: string, startsAt: string, user?: string, more: { cancelled?: true; hidden?: true } = {}) => {
      await db.execute({
        sql: "INSERT INTO bookings (id, created_at, payload, starts_at, cancelled_at, hidden) VALUES (?, 'x', '{}', ?, ?, ?)",
        args: [id, startsAt, more.cancelled ? "x" : null, more.hidden ? "removed" : null],
      });
      if (!user) return;
      await db.execute({ sql: "INSERT OR IGNORE INTO calendars (id, user_id, platform, status, created_at, updated_at) VALUES (?, ?, 'google_calendar', 'connected', 'x', 'x')", args: [`c-${user}`, user] });
      await db.execute({ sql: "INSERT INTO calendar_bots (id, event_id, calendar_id, booking_id, status, created_at, updated_at) VALUES (?, ?, ?, ?, 'scheduled', 'x', 'x')", args: [`k-${id}`, `e-${id}`, `c-${user}`, id] });
    };
    await add("won", "2026-12-20T15:00:00Z", "u1");
    await add("missed", "2026-12-21T15:00:00Z", "u1");
    await add("unsaid", "2026-12-22T15:00:00.000Z", "u1");
    await add("poor", "2026-12-23T15:00:00Z", "u2");
    await add("alone", "2026-12-24T15:00:00Z");
    await add("old", "2026-10-01T15:00:00Z", "u1");
    await add("soon", "2026-12-29T15:00:00Z", "u1");
    await add("off", "2026-12-19T15:00:00Z", "u1", { cancelled: true });
    await add("gone", "2026-12-18T15:00:00Z", "u1", { hidden: true });
    await saveOutcome(db, "won", said("won"), "u1");
    await saveOutcome(db, "missed", said("no_show"), "u1");
    await saveOutcome(db, "poor", said("not_fit"), "u2");
    await saveOutcome(db, "alone", said("lost"), "u2");
    await saveOutcome(db, "old", said("lost"), "u1");
    return db;
  }

  it("counts the company's for an owner, and a rep's own", async () => {
    const db = await twoReps();
    const count = async (userId: string, owner: boolean, from: Date | null = since) => countCalls(await callOutcomes(db, { userId, owner }, from, now));
    expect(await count("boss", true)).toEqual({ booked: 5, showed: 3, fit: 2, won: 1, unsaid: 1 });
    expect(await count("u1", false)).toEqual({ booked: 3, showed: 1, fit: 1, won: 1, unsaid: 1 });
    // The call on nobody's calendar counts for the rep who recorded it.
    expect(await count("u2", false)).toEqual({ booked: 2, showed: 2, fit: 1, won: 0, unsaid: 0 });
    expect(await count("u3", false)).toMatchObject({ booked: 0 });
    expect(await count("u1", false, null)).toMatchObject({ booked: 4, showed: 2 });
  });

  it("moves with an outcome that is changed", async () => {
    const db = await twoReps();
    await saveOutcome(db, "missed", said("lost"), "u1");
    expect(countCalls(await callOutcomes(db, { userId: "u1", owner: false }, since, now))).toMatchObject({ booked: 3, showed: 2, fit: 2, won: 1 });
    expect(await dealFor(db, "missed")).toMatchObject({ stage: "lost" });
  });
});
