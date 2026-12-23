import { join } from "node:path";
import { type ControlDb, openControlDb } from "@prepwon/db";
import { afterEach, describe, expect, it } from "vitest";
import { liveCalls, liveLabel } from "@/lib/server/live-calls";
import { tempDir } from "./helpers";

const opened: ControlDb[] = [];
afterEach(() => {
  for (const db of opened.splice(0)) db.close();
});

const NOW = new Date("2026-12-17T12:00:00Z");
const OWNER = { userId: "u-owner", role: "owner" };
const SAM = { userId: "u-sam", role: "member" };

async function orgDb() {
  const dir = tempDir();
  const control = openControlDb({ url: `file:${join(dir, "control.db")}`, dataDir: join(dir, "orgs") });
  opened.push(control);
  await control.migrate();
  const org = await control.createOrg({ name: "Acme Automation" });
  const db = await control.openOrgDb(org.id);
  const book = async (id: string, startsAt: string, name: string, url = "https://meet.google.com/abc-defg-hij") => {
    const payload = { prospectName: name, prospectEmail: `${id}@prospect.example` };
    await db.execute({
      sql: "INSERT INTO bookings (id, created_at, payload, prospect_email, meeting_url, starts_at) VALUES (?, ?, ?, ?, ?, ?)",
      args: [id, startsAt, JSON.stringify(payload), payload.prospectEmail, url, startsAt],
    });
  };
  const bot = (id: string, booking: string, status = "scheduled") =>
    db.execute({ sql: "INSERT INTO calls (id, booking_id, status, created_at) VALUES (?, ?, ?, 'x')", args: [id, booking, status] });
  const calendar = (id: string, userId: string, email: string) =>
    db.execute({
      sql: "INSERT INTO calendars (id, user_id, platform, email, status, created_at, updated_at) VALUES (?, ?, 'google_calendar', ?, 'connected', 'x', 'x')",
      args: [id, userId, email],
    });
  const calBot = (id: string, calendarId: string, startsAt: string, booking: string | null = null, url = "https://us02web.zoom.us/j/1") =>
    db.execute({
      sql: "INSERT INTO calendar_bots (id, event_id, calendar_id, status, meeting_url, starts_at, created_at, updated_at, booking_id) VALUES (?, ?, ?, 'scheduled', ?, ?, 'x', 'x', ?)",
      args: [id, `ev-${id}`, calendarId, url, startsAt, booking],
    });
  return { db, book, bot, calendar, calBot };
}

describe("liveCalls", () => {
  it("lists every call on now or starting within 15 minutes, soonest first", async () => {
    const { db, book, bot } = await orgDb();
    expect(await liveCalls(db, OWNER, NOW)).toEqual([]);
    await book("tomorrow", "2026-12-18T12:00:00Z", "Tia Tomorrow");
    await bot("c-tomorrow", "tomorrow");
    await book("morning", "2026-12-17T09:00:00Z", "Mo Morning"); // three hours ago: over
    await bot("c-morning", "morning");
    await book("failed", "2026-12-17T11:50:00Z", "Fay Failed");
    await bot("c-failed", "failed", "failed");
    await book("earlier", "2026-12-17T10:30:00Z", "Ed Earlier");
    await bot("c-earlier", "earlier");
    await book("soon", "2026-12-17T12:10:00Z", "Sam Soon");
    await bot("c-soon", "soon");
    await book("off", "2026-12-17T11:55:00Z", "Cal Off");
    await bot("c-off", "off");
    await db.execute({ sql: "UPDATE bookings SET cancelled_at = ? WHERE id = 'off'", args: [NOW.toISOString()] });
    const calls = await liveCalls(db, OWNER, NOW);
    expect(calls.map((c) => [c.callId, c.title, c.platform])).toEqual([
      ["c-earlier", "Ed Earlier", "Google Meet"],
      ["c-soon", "Sam Soon", "Google Meet"],
    ]);
    expect(calls[0]).toMatchObject({ source: "booking", rep: null, email: "earlier@prospect.example", bookingId: "earlier" });
  });

  it("drops a call once its recording ends", async () => {
    const { db, book, bot, calendar, calBot } = await orgDb();
    await calendar("cal", "owner-1", "rep@agency.example");
    await book("a", "2026-12-17T11:30:00Z", "Ann Over");
    await bot("c-a", "a");
    await book("b", "2026-12-17T11:30:00Z", "Bo On");
    await bot("c-b", "b");
    await calBot("k-over", "cal", "2026-12-17T11:35:00Z");
    await calBot("k-on", "cal", "2026-12-17T11:35:00Z");
    for (const [id, source, booking] of [["c-a", "booking", "a"], ["k-over", "calendar", null]] as const)
      await db.execute({
        sql: "INSERT INTO call_notes (id, source, booking_id, bot_id, status, created_at, updated_at) VALUES (?, ?, ?, 'bot', 'transcribing', ?, ?)",
        args: [id, source, booking, "2026-12-17T11:55:00Z", "2026-12-17T11:55:00Z"],
      });
    expect((await liveCalls(db, OWNER, NOW)).map((c) => c.callId)).toEqual(["c-b", "k-on"]);
  });

  it("names a call by the company its report found, as the Calls page does", async () => {
    const { db, book, bot, calendar, calBot } = await orgDb();
    await book("rr", "2026-12-17T11:50:00Z", "Dana Ortiz");
    await bot("c-rr", "rr");
    await db.execute({
      sql: "INSERT INTO reports (id, booking_id, status, content, created_at, updated_at) VALUES ('r-rr', 'rr', 'ready', ?, 'x', 'x')",
      args: [JSON.stringify({ company: { name: "Ridge Roofing Co" } })],
    });
    await book("js", "2026-12-17T11:55:00Z", "js");
    await calendar("cal-sam", "u-sam", "sam@acme.test");
    await calBot("k-js", "cal-sam", "2026-12-17T11:55:00Z", "js");
    expect((await liveCalls(db, OWNER, NOW)).map((c) => c.title)).toEqual(["Ridge Roofing Co", "js@prospect.example"]);
  });

  it("adds calendar meetings, each with its rep; a member sees only their own calendar's", async () => {
    const { db, book, calendar, calBot } = await orgDb();
    await calendar("cal-sam", "u-sam", "sam@acme.test");
    await calendar("cal-ann", "u-ann", "ann@acme.test");
    await book("cb", "2026-12-17T11:40:00Z", "Dana Ortiz");
    await calBot("k-sam", "cal-sam", "2026-12-17T11:40:00Z", "cb");
    await calBot("k-ann", "cal-ann", "2026-12-17T11:45:00Z");
    await calBot("k-late", "cal-ann", "2026-12-17T13:00:00Z");
    const all = await liveCalls(db, OWNER, NOW);
    expect(all.map((c) => [c.callId, c.title, c.rep, c.source])).toEqual([
      ["k-sam", "Dana Ortiz", "sam@acme.test", "calendar"],
      ["k-ann", "Meeting On Zoom", "ann@acme.test", "calendar"],
    ]);
    expect((await liveCalls(db, SAM, NOW)).map((c) => c.callId)).toEqual(["k-sam"]);
  });

  it("shows a booking once when both its booking bot and a calendar bot are on it", async () => {
    const { db, book, bot, calendar, calBot } = await orgDb();
    await book("both", "2026-12-17T11:50:00Z", "Bo Both");
    await bot("c-both", "both");
    await calendar("cal-sam", "u-sam", "sam@acme.test");
    await calBot("k-both", "cal-sam", "2026-12-17T11:50:00Z", "both");
    expect((await liveCalls(db, OWNER, NOW)).map((c) => c.callId)).toEqual(["c-both"]);
  });
});

describe("liveLabel", () => {
  it("says how long a call has run, or when it starts", () => {
    expect(liveLabel("2026-12-17T12:08:00Z", NOW)).toBe("Starts In 8 Min");
    expect(liveLabel("2026-12-17T12:00:00Z", NOW)).toBe("Starting Now");
    expect(liveLabel("2026-12-17T11:48:00Z", NOW)).toBe("Live · 12 Min");
    expect(liveLabel("2026-12-17T11:00:00Z", NOW)).toBe("Live · 1 Hr");
    expect(liveLabel("2026-12-17T10:55:00Z", NOW)).toBe("Live · 1 Hr 5 Min");
  });
});
