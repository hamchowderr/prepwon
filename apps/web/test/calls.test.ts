import { join } from "node:path";
import { type ControlDb, openControlDb } from "@prepwon/db";
import { afterEach, describe, expect, it, vi } from "vitest";
import { addBot, bookedCall, bookedCalls, bookingOwners, hasBookings, nextCall, platformName, rerunReport, rowBot } from "@/lib/server/calls";
import { tempDir } from "./helpers";

const opened: ControlDb[] = [];
afterEach(() => {
  for (const db of opened.splice(0)) db.close();
});

const NOW = new Date("2026-12-17T12:00:00Z");

/** An org database with bookings as the server's booking workflow writes them. */
async function orgDb() {
  const dir = tempDir();
  const control = openControlDb({ url: `file:${join(dir, "control.db")}`, dataDir: join(dir, "orgs") });
  opened.push(control);
  await control.migrate();
  const org = await control.createOrg({ name: "Acme Automation" });
  const db = await control.openOrgDb(org.id);
  const book = async (id: string, startsAt: string, name: string) => {
    const payload = { prospectName: name, prospectEmail: `${id}@prospect.example`, website: `https://${id}.example`, meetingUrl: "https://meet.google.com/abc-defg-hij", startAt: startsAt };
    await db.execute({
      sql: "INSERT INTO bookings (id, created_at, payload, prospect_email, prospect_website, meeting_url, starts_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
      args: [id, startsAt, JSON.stringify(payload), payload.prospectEmail, payload.website, payload.meetingUrl, startsAt],
    });
  };
  return { db, book };
}

describe("booked calls", () => {
  it("has nothing for a new org, so the screens show the sample", async () => {
    const { db } = await orgDb();
    expect(await nextCall(db, NOW)).toBeNull();
    expect(await bookedCalls(db, NOW)).toEqual({ upcoming: [], past: [] });
    expect(await hasBookings(db)).toBe(false);
  });

  it("knows a company has bookings once one arrives, even a past one", async () => {
    const { db } = await orgDb();
    await db.execute({ sql: "INSERT INTO bookings (id, created_at, payload, starts_at) VALUES ('old', 'x', '{}', ?)", args: ["2020-01-01T10:00:00.000Z"] });
    expect(await hasBookings(db)).toBe(true);
  });

  it("says whose calendar each booking is on", async () => {
    const { db } = await orgDb();
    for (const [id, user] of [["cal-a", "u1"], ["cal-b", "u2"]] as const)
      await db.execute({ sql: "INSERT INTO calendars (id, user_id, platform, status, created_at, updated_at) VALUES (?, ?, 'google_calendar', 'connected', 'x', 'x')", args: [id, user] });
    for (const [id, cal, booking] of [["k1", "cal-a", "b1"], ["k2", "cal-b", "b2"], ["k3", "cal-a", null], ["k4", "cal-b", "b1"]] as const)
      await db.execute({ sql: "INSERT INTO calendar_bots (id, event_id, calendar_id, status, booking_id, created_at, updated_at) VALUES (?, ?, ?, 'scheduled', ?, 'x', 'x')", args: [id, `ev-${id}`, cal, booking] });
    expect(Object.fromEntries(await bookingOwners(db))).toEqual({ b1: ["u1", "u2"], b2: ["u2"] });
  });

  it("lists coming-up calls soonest first and past calls newest first, with their report and bot", async () => {
    const { db, book } = await orgDb();
    await book("later", "2026-12-19T15:00:00Z", "Lee Later");
    await book("soon", "2026-12-17T11:30:00Z", "Sam Soon"); // started 30 minutes ago: still coming up
    await book("old", "2026-12-10T15:00:00Z", "Olive Old");
    await book("older", "2026-12-01T15:00:00Z", "Otto Older");
    const report = { version: 1, company: { name: "Soon Roofing", domain: null, description: null }, industry: "Roofing", problems: [] };
    await db.execute({ sql: "INSERT INTO reports (id, booking_id, status, content, created_at, updated_at) VALUES ('r1', 'soon', 'ready', ?, ?, ?)", args: [JSON.stringify(report), "x", "x"] });
    await db.execute({ sql: "INSERT INTO reports (id, booking_id, status, created_at, updated_at) VALUES ('r2', 'later', 'researching', ?, ?)", args: ["x", "x"] });
    await db.execute({ sql: "INSERT INTO calls (id, booking_id, status, join_at, created_at) VALUES ('c1', 'soon', 'scheduled', '2026-12-17T11:29:00Z', 'x')", args: [] });

    const { upcoming, past } = await bookedCalls(db, NOW);
    expect(upcoming.map((c) => c.bookingId)).toEqual(["soon", "later"]);
    expect(past.map((c) => c.bookingId)).toEqual(["old", "older"]);
    expect(upcoming[0]).toMatchObject({
      prospect: { name: "Sam Soon", email: "soon@prospect.example", website: "https://soon.example" },
      report: { status: "ready", content: { company: { name: "Soon Roofing" } } },
      bot: { callId: "c1", status: "scheduled", joinAt: "2026-12-17T11:29:00Z", note: null },
    });
    expect(upcoming[1]).toMatchObject({ report: { status: "researching", content: null }, bot: null });
    expect(past[0]!.report).toBeNull();

    expect((await nextCall(db, NOW))!.bookingId).toBe("soon");
    expect((await nextCall(db, new Date("2027-01-01T00:00:00Z")))!.bookingId).toBe("later");
    expect((await bookedCall(db, "old"))!.prospect.name).toBe("Olive Old");
    expect(await bookedCall(db, "missing")).toBeNull();
  });

  it("moves a cancelled call out of the coming-up list and never shows it as live", async () => {
    const { db, book } = await orgDb();
    await book("kept", "2026-12-17T12:05:00Z", "Kim Kept");
    await book("called-off", "2026-12-17T12:10:00Z", "Cal Off");
    await db.execute("INSERT INTO calls (id, booking_id, status, created_at) VALUES ('c-off', 'called-off', 'scheduled', 'x')");
    await db.execute({ sql: "UPDATE bookings SET cancelled_at = ? WHERE id = 'called-off'", args: [NOW.toISOString()] });
    const { upcoming, past } = await bookedCalls(db, NOW);
    expect(upcoming.map((c) => c.bookingId)).toEqual(["kept"]);
    expect(past.map((c) => [c.bookingId, c.cancelledAt])).toEqual([["called-off", NOW.toISOString()]]);
    expect(upcoming[0]!.cancelledAt).toBeNull();
  });

  it("names the meeting platform from its link", () => {
    expect(platformName("https://us02web.zoom.us/j/123")).toBe("Zoom");
    expect(platformName("https://meet.google.com/abc-defg-hij")).toBe("Google Meet");
    expect(platformName("https://teams.microsoft.com/l/meetup-join/x")).toBe("Microsoft Teams");
    expect(platformName("https://example.com/call")).toBeNull();
    expect(platformName("not a url")).toBeNull();
    expect(platformName(null)).toBeNull();
  });
});

describe("running a report again", () => {
  const env = { PREPWON_API_URL: "https://api.example" };

  it("asks the API server with the rep's cookie", async () => {
    const ok = vi.fn(async () => Response.json({ status: "researching" }, { status: 202 }));
    expect(await rerunReport("org_1", "bk 1", "c=1", env, ok)).toEqual({ ok: true });
    expect(ok).toHaveBeenCalledWith("https://api.example/orgs/org_1/bookings/bk%201/report", expect.objectContaining({ method: "POST", headers: { cookie: "c=1" } }));
  });

  it("says why when the report is running or the meeting was cancelled", async () => {
    const running = vi.fn(async () => Response.json({ error: "running" }, { status: 409 }));
    expect(await rerunReport("org_1", "bk1", null, env, running)).toEqual({ error: "This report is being made right now." });
    const cancelled = vi.fn(async () => Response.json({ error: "cancelled" }, { status: 409 }));
    expect(await rerunReport("org_1", "bk1", null, env, cancelled)).toEqual({ error: "This meeting was cancelled." });
    const broken = vi.fn(async () => new Response("oops", { status: 500 }));
    expect(await rerunReport("org_1", "bk1", null, env, broken)).toEqual({ error: "The report could not be started again. Try again in a moment." });
  });
});

describe("adding a bot", () => {
  const env = { PREPWON_API_URL: "https://api.example" };
  const answer = (body: object, status = 200) => vi.fn(async () => Response.json(body, { status }));

  it("asks the API server with the rep's cookie and the link they gave", async () => {
    const ok = answer({ status: "scheduled", note: null });
    expect(await addBot("org_1", "bk 1", "https://zoom.us/j/1", "c=1", env, ok)).toEqual({ ok: true });
    expect(ok).toHaveBeenCalledWith(
      "https://api.example/orgs/org_1/bookings/bk%201/bot",
      expect.objectContaining({ method: "POST", body: JSON.stringify({ meetingUrl: "https://zoom.us/j/1" }), headers: { cookie: "c=1", "content-type": "application/json" } }),
    );
  });

  it("asks for a link, and says why no bot was added", async () => {
    expect(await addBot("o", "b", undefined, null, env, answer({ error: "no_link", message: "No link." }, 409))).toEqual({ error: "No link.", needsLink: true });
    expect(await addBot("o", "b", "x", null, env, answer({ error: "bad_link", message: "Bad link." }, 422))).toEqual({ error: "Bad link.", needsLink: true });
    expect(await addBot("o", "b", undefined, null, env, answer({ status: "no_bot", note: "Minutes used up." }))).toEqual({ error: "Minutes used up." });
    expect(await addBot("o", "b", undefined, null, env, answer({ error: "over", message: "This meeting is over." }, 409))).toEqual({ error: "This meeting is over." });
    expect(await addBot("o", "b", undefined, null, env, answer({ error: "x", message: "internal detail" }, 500))).toEqual({ error: "The bot could not be added. Try again in a moment." });
  });

  it("draws each bot state", () => {
    const call = (status?: "pending" | "scheduled" | "no_bot" | "failed") =>
      rowBot({ bot: status ? { callId: "c", status, joinAt: "2026-12-17T12:00:00Z", note: null } : null } as never);
    expect([call(), call("no_bot"), call("pending"), call("failed")].map((b) => b.state)).toEqual(["none", "none", "setup", "failed"]);
    expect(call("scheduled")).toEqual({ state: "on", joinAt: "2026-12-17T12:00:00Z" });
  });
});
