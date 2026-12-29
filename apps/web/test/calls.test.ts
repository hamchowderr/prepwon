import { join } from "node:path";
import { type ControlDb, openControlDb } from "@prepwon/db";
import { afterEach, describe, expect, it, vi } from "vitest";
import { addBot, allCalls, bookedCall, bookedCalls, bookingOwners, callsBetween, callsToPractice, formAnswers, hasBookings, moveRecording, needsWebsite, nextCall, noRecordingComing, otherCallsFor, platformName, removeCalls, rerunReport, rowBot, sendCallWords, setRecordBy } from "@/lib/server/calls";
import { pageOf } from "@/lib/paging";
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
  const booking = (id: string, startsAt: string, name: string) => {
    const payload = { prospectName: name, prospectEmail: `${id}@prospect.example`, website: `https://${id}.example`, meetingUrl: "https://meet.google.com/abc-defg-hij", startAt: startsAt };
    return {
      sql: "INSERT INTO bookings (id, created_at, payload, prospect_email, prospect_website, meeting_url, starts_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
      args: [id, startsAt, JSON.stringify(payload), payload.prospectEmail, payload.website, payload.meetingUrl, startsAt],
    };
  };
  const book = async (id: string, startsAt: string, name: string) => {
    await db.execute(booking(id, startsAt, name));
  };
  return { db, book, booking };
}

describe("booked calls", () => {
  it("reads what the prospect wrote on the form, and none when they wrote nothing", async () => {
    const { db, book } = await orgDb();
    await book("b1", "2026-12-18T12:00:00Z", "Dana");
    expect(await formAnswers(db, "b1")).toEqual([]);
    const answers = [{ question: "Your role", answer: "Owner\nand estimator" }];
    await db.execute({ sql: "UPDATE bookings SET form_answers = ? WHERE id = 'b1'", args: [JSON.stringify(answers)] });
    expect(await formAnswers(db, "b1")).toEqual(answers);
    expect(await formAnswers(db, "gone")).toEqual([]);
  });

  it("has nothing for a new org, so the screens show the sample", async () => {
    const { db } = await orgDb();
    expect(await bookedCalls(db, NOW)).toEqual({ upcoming: [], past: [] });
    expect(await hasBookings(db)).toBe(false);
  });

  it("knows a company has bookings once one arrives, even a past one", async () => {
    const { db } = await orgDb();
    await db.execute({ sql: "INSERT INTO bookings (id, created_at, payload, starts_at) VALUES ('old', 'x', '{}', ?)", args: ["2020-01-01T10:00:00.000Z"] });
    expect(await hasBookings(db)).toBe(true);
  });

  it("leaves out bookings ruled out, skipped or removed, and keeps really cancelled ones", async () => {
    const { db, book } = await orgDb();
    for (const id of ["on", "off", "coach", "skipped", "removed"]) await book(id, "2026-12-19T15:00:00Z", id);
    await db.execute("UPDATE bookings SET cancelled_at = 'x' WHERE id != 'on'");
    for (const [id, why] of [["coach", "not_sales"], ["skipped", "skipped"], ["removed", "removed"]] as const) await db.execute({ sql: "UPDATE bookings SET hidden = ? WHERE id = ?", args: [why, id] });
    for (const list of [await bookedCalls(db, NOW), await allCalls(db, NOW)]) {
      expect(list.upcoming.map((c) => c.bookingId)).toEqual(["on"]);
      expect(list.past.map((c) => c.bookingId)).toEqual(["off"]);
    }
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

  it("finds the rep's next call for the desktop app: theirs or nobody's, never a teammate's", async () => {
    const { db, book } = await orgDb();
    expect(await nextCall(db, "u1", NOW)).toBeNull();
    await book("gone", "2026-12-17T10:00:00Z", "Olive Old");
    await book("theirs", "2026-12-17T13:00:00Z", "Tess Teammate");
    await book("mine", "2026-12-17T14:00:00Z", "Dana Ortiz");
    await book("nobodys", "2026-12-17T15:00:00Z", "Nia Nobody");
    for (const [cal, user, id] of [["cal-a", "u1", "mine"], ["cal-b", "u2", "theirs"]] as const) {
      await db.execute({ sql: "INSERT INTO calendars (id, user_id, platform, status, created_at, updated_at) VALUES (?, ?, 'google_calendar', 'connected', 'x', 'x')", args: [cal, user] });
      await db.execute({ sql: "INSERT INTO calendar_bots (id, event_id, calendar_id, status, booking_id, created_at, updated_at) VALUES (?, ?, ?, 'scheduled', ?, 'x', 'x')", args: [`k-${id}`, `ev-${id}`, cal, id] });
    }
    const link = "https://meet.google.com/abc-defg-hij";
    expect(await nextCall(db, "u1", NOW)).toEqual({ bookingId: "mine", name: "Dana Ortiz", person: "Dana Ortiz", startsAt: "2026-12-17T14:00:00Z", meetingUrl: link });
    // Once a report names the company, the person is told apart from it.
    await db.execute({ sql: "INSERT INTO reports (id, booking_id, status, content, created_at, updated_at) VALUES ('r', 'mine', 'ready', ?, 'x', 'x')", args: [JSON.stringify({ company: { name: "Ridge Roofing" } })] });
    expect(await nextCall(db, "u1", NOW)).toMatchObject({ name: "Ridge Roofing", person: "Dana Ortiz" });
    expect((await nextCall(db, "u2", NOW))?.bookingId).toBe("theirs");
    // A removed or cancelled call is passed over.
    await db.execute("UPDATE bookings SET hidden = 'removed' WHERE id = 'mine'");
    expect((await nextCall(db, "u1", NOW))?.bookingId).toBe("nobodys");
    await db.execute("UPDATE bookings SET cancelled_at = 'x' WHERE id = 'nobodys'");
    expect(await nextCall(db, "u1", NOW)).toBeNull();
  });

  it("lists the rep's calls of one day for the desktop app, over ones included", async () => {
    const { db, book } = await orgDb();
    await book("yesterday", "2026-12-17T07:59:59Z", "Yan Yesterday");
    await book("over", "2026-12-17T08:00:00Z", "Olive Over");
    await book("cancelled", "2026-12-17T11:00:00Z", "Cass Cancelled");
    await book("theirs", "2026-12-17T13:00:00Z", "Tess Teammate");
    await book("later", "2026-12-17T20:00:00Z", "Lee Later");
    await book("tomorrow", "2026-12-18T08:00:00Z", "Tom Tomorrow");
    await db.execute("UPDATE bookings SET cancelled_at = 'x' WHERE id = 'cancelled'");
    await db.execute("INSERT INTO calendars (id, user_id, platform, status, created_at, updated_at) VALUES ('cal', 'u2', 'google_calendar', 'connected', 'x', 'x')");
    await db.execute("INSERT INTO calendar_bots (id, event_id, calendar_id, status, booking_id, created_at, updated_at) VALUES ('k', 'ev', 'cal', 'scheduled', 'theirs', 'x', 'x')");
    const day = [new Date("2026-12-17T00:00:00-08:00"), new Date("2026-12-18T00:00:00-08:00")] as const;
    const calls = await callsBetween(db, "u1", ...day, NOW);
    expect(calls.map((c) => c.bookingId)).toEqual(["over", "later"]);
    expect(calls[0]).toEqual({ bookingId: "over", name: "Olive Over", person: "Olive Over", startsAt: "2026-12-17T08:00:00Z", meetingUrl: "https://meet.google.com/abc-defg-hij" });
    expect((await callsBetween(db, "u2", ...day, NOW)).map((c) => c.bookingId)).toEqual(["over", "theirs", "later"]);
  });

  it("offers the recorder's other calls for a computer recording, closest in time first, to them or an owner", async () => {
    const { db, book } = await orgDb();
    await book("here", "2026-12-17T08:00:00Z", "Hana Here");
    await book("after", "2026-12-17T10:00:00Z", "Ada After");
    await book("before", "2026-12-17T07:30:00Z", "Bo Before");
    await book("theirs", "2026-12-17T08:30:00Z", "Theo Theirs");
    await db.execute("INSERT INTO calendars (id, user_id, platform, status, created_at, updated_at) VALUES ('cal', 'u2', 'google_calendar', 'connected', 'x', 'x')");
    await db.execute("INSERT INTO calendar_bots (id, event_id, calendar_id, status, booking_id, created_at, updated_at) VALUES ('k', 'ev', 'cal', 'scheduled', 'theirs', 'x', 'x')");
    const asked = async (userId: string, owner = false) => (await otherCallsFor(db, "here", { userId, owner }, NOW))?.map((c) => c.bookingId) ?? null;

    // A bot's own recording belongs to its meeting.
    await db.execute("INSERT INTO call_notes (id, source, booking_id, bot_id, status, created_at, updated_at) VALUES ('c1', 'booking', 'here', '', 'ready', 'x', 'x')");
    expect(await asked("u1")).toBeNull();
    await db.execute("INSERT INTO desktop_recordings (id, booking_id, user_id, status, created_at, started_at) VALUES ('r1', 'here', 'u1', 'noted', 'x', '2026-12-17T08:01:00Z')");
    expect(await asked("u1")).toEqual(["before", "after"]);
    expect(await asked("u2")).toBeNull();
    expect(await asked("u2", true)).toEqual(["before", "after"]);

    for (const change of ["status = 'writing'", "status = 'ready', typed = 'my words'", "typed = NULL, recording_deleted_at = 'x'"]) {
      await db.execute(`UPDATE call_notes SET ${change}`);
      expect(await asked("u1"), change).toBeNull();
    }
    await db.execute("UPDATE call_notes SET recording_deleted_at = NULL");
    await db.execute("UPDATE desktop_recordings SET status = 'failed'");
    expect(await asked("u1")).toBeNull();
  });

  it("moves a recording through the API server, and passes on what could not follow or why it stayed", async () => {
    const env = { PREPWON_API_URL: "http://api.example" };
    const answer = (status: number, body: unknown) => vi.fn(async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;
    const ok = answer(200, { left: ["Check the page."] });
    expect(await moveRecording("o1", "bk/1", "bk2", "sid=1", env, ok)).toEqual({ left: ["Check the page."] });
    const [url, init] = vi.mocked(ok).mock.calls[0]!;
    expect(String(url)).toContain("/orgs/o1/bookings/bk%2F1/move-recording");
    expect(init).toMatchObject({ method: "POST", body: '{"to":"bk2"}' });
    expect(await moveRecording("o1", "bk1", "bk2", null, env, answer(409, { message: "That call already has its own notes. Pick another call." }))).toEqual({ error: "That call already has its own notes. Pick another call." });
    expect(await moveRecording("o1", "bk1", "bk2", null, env, answer(404, { message: "no" }))).toEqual({ error: "The recording could not be moved. Try again in a moment." });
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

    // Only a finished report gives Prepwon an owner to play.
    expect((await callsToPractice(db, NOW)).map((c) => c.bookingId)).toEqual(["soon"]);
    expect((await bookedCall(db, "old"))!.prospect.name).toBe("Olive Old");
    expect(await bookedCall(db, "missing")).toBeNull();
  });

  it("says why the last run did not replace a report, and reads one that holds only notes as none", async () => {
    const { db, book } = await orgDb();
    await book("kept", "2026-12-17T12:05:00Z", "Kim Kept");
    await db.execute({ sql: "INSERT INTO reports (id, booking_id, status, content, run, created_at, updated_at) VALUES ('rk', 'kept', 'ready', ?, ?, 'x', 'x')", args: [JSON.stringify({ company: { name: "Kept Co" }, facts: [] }), JSON.stringify({ failed: "The research did not finish." })] });
    expect((await bookedCall(db, "kept"))!.report).toMatchObject({ status: "ready", content: { company: { name: "Kept Co" } }, failed: "The research did not finish." });
    await db.execute({ sql: "UPDATE reports SET content = ?, run = NULL", args: [JSON.stringify({ version: 1, notes: ["x"] })] });
    expect((await bookedCall(db, "kept"))!.report).toMatchObject({ status: "ready", content: null, failed: null, stalled: false });
  });

  it("reads the step a run is on, what the last one changed, and a run that was cut off", async () => {
    const { db, book } = await orgDb();
    await book("going", "2026-12-17T12:05:00Z", "Gia Going");
    const ago = (minutes: number) => new Date(NOW.getTime() - minutes * 60_000).toISOString();
    await db.execute({ sql: "INSERT INTO reports (id, booking_id, status, run, created_at, updated_at) VALUES ('rg', 'going', 'researching', ?, 'x', ?)", args: [JSON.stringify({ was: "ready", step: "answer" }), ago(2)] });
    expect((await bookedCall(db, "going", NOW))!.report).toMatchObject({ status: "researching", step: "answer", stalled: false });
    await db.execute({ sql: "UPDATE reports SET updated_at = ?", args: [ago(16)] });
    expect((await bookedCall(db, "going", NOW))!.report!.stalled).toBe(true);
    const changes = { at: ago(1), found: ["Hiring"], changed: [], gone: [] };
    await db.execute({ sql: "UPDATE reports SET status = 'ready', run = ?", args: [JSON.stringify({ changes })] });
    expect((await bookedCall(db, "going", NOW))!.report).toMatchObject({ stalled: false, step: null, changes });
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

  it("moves a call to past when its recording ends, or an hour after it started", async () => {
    const { db, book } = await orgDb();
    const at = (minutes: number) => new Date(NOW.getTime() + minutes * 60_000).toISOString();
    const recorded = (id: string, booking: string, when: string, status = "ready") =>
      db.execute({ sql: "INSERT INTO call_notes (id, source, booking_id, bot_id, status, created_at, updated_at) VALUES (?, 'booking', ?, 'bot', ?, ?, ?)", args: [id, booking, status, when, when] });
    await book("talking", at(-40), "Still Talking");
    await book("done", at(-40), "Done Early");
    await recorded("n1", "done", at(-5), "transcribing");
    await book("silent", at(-61), "No Recording");
    // Recorded last week, then moved to tomorrow: it is coming up again.
    await book("moved", at(24 * 60), "Moved On");
    await recorded("n2", "moved", at(-7 * 24 * 60));

    for (const list of [await bookedCalls(db, NOW), await allCalls(db, NOW)]) {
      expect(list.upcoming.map((c) => [c.bookingId, c.over])).toEqual([["talking", false], ["moved", false]]);
      expect(list.past.map((c) => [c.bookingId, c.over])).toEqual([["done", true], ["silent", true]]);
    }
    expect((await bookedCall(db, "done", NOW))!.over).toBe(true);
    expect((await bookedCall(db, "talking", NOW))!.over).toBe(false);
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

  it("sends the website a rep typed, and passes on what is wrong with it", async () => {
    const ok = vi.fn(async () => Response.json({ status: "researching" }, { status: 202 }));
    expect(await rerunReport("org_1", "bk1", "c=1", env, ok, "ridge.example")).toEqual({ ok: true });
    expect(ok).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({ body: JSON.stringify({ website: "ridge.example" }) }));
    const bad = vi.fn(async () => Response.json({ error: "invalid", message: "There is no website at that address. Check the spelling." }, { status: 400 }));
    expect(await rerunReport("org_1", "bk1", null, env, bad, "x")).toEqual({ error: "There is no website at that address. Check the spelling." });
  });
});

describe("needsWebsite", () => {
  const call = (website: string, status: "ready" | "incomplete" | "researching" | null, facts: unknown[] = [], cancelledAt: string | null = null) =>
    ({ cancelledAt, prospect: { website }, report: status && { status, content: { facts } } }) as unknown as Parameters<typeof needsWebsite>[0];

  it("asks when there is none, or when the one given told us nothing", () => {
    expect(needsWebsite(call("", "incomplete"))).toBe(true);
    expect(needsWebsite(call("", null))).toBe(true);
    expect(needsWebsite(call("https://ridge.example", "incomplete"))).toBe(true);
  });
  it("does not ask while it runs, once there are facts, or for a cancelled meeting", () => {
    expect(needsWebsite(call("", "researching"))).toBe(false);
    expect(needsWebsite(call("https://ridge.example", "incomplete", [{}]))).toBe(false);
    expect(needsWebsite(call("https://ridge.example", "ready"))).toBe(false);
    expect(needsWebsite(call("", "incomplete", [], "2026-12-17T12:00:00Z"))).toBe(false);
  });
});

describe("a call nobody recorded", () => {
  const at = (h: number) => new Date(NOW.getTime() - h * 3_600_000).toISOString();
  const bot = (status: "scheduled" | "no_bot" | "failed") => ({ callId: "c1", status, joinAt: null, note: null });
  it("asks for notes once the call started, and waits for a bot that may still be in it", () => {
    expect(noRecordingComing({ startsAt: at(-1), cancelledAt: null, bot: bot("no_bot") }, NOW)).toBe(false);
    expect(noRecordingComing({ startsAt: at(0.2), cancelledAt: null, bot: bot("no_bot") }, NOW)).toBe(true);
    expect(noRecordingComing({ startsAt: at(0.2), cancelledAt: null, bot: null }, NOW)).toBe(true);
    expect(noRecordingComing({ startsAt: at(1), cancelledAt: null, bot: bot("scheduled") }, NOW)).toBe(false);
    expect(noRecordingComing({ startsAt: at(3), cancelledAt: null, bot: bot("scheduled") }, NOW)).toBe(true);
    expect(noRecordingComing({ startsAt: at(3), cancelledAt: at(4), bot: null }, NOW)).toBe(false);
  });
  it("sends the notes and passes on what was wrong with them", async () => {
    const env = { PREPWON_API_URL: "https://api.test" };
    const fetcher = vi.fn<typeof fetch>(async () => Response.json({ status: "writing" }, { status: 202 }));
    expect(await sendCallWords("org1", "bk1", { text: "What Dana said" }, "c=1", env, fetcher)).toEqual({ ok: true });
    expect(fetcher.mock.calls[0]![0]).toBe("https://api.test/orgs/org1/bookings/bk1/notes");
    expect(JSON.parse(String(fetcher.mock.calls[0]![1]!.body))).toEqual({ text: "What Dana said" });
    const refuse = async () => Response.json({ message: "This call already has notes" }, { status: 409 });
    expect(await sendCallWords("org1", "bk1", { text: "x" }, null, env, refuse)).toEqual({ error: "This call already has notes." });
    const down = async () => Response.json({ message: "boom" }, { status: 500 });
    expect(await sendCallWords("org1", "bk1", { text: "x" }, null, env, down)).toEqual({ error: "That could not be saved. Try again in a moment." });
  });
});

describe("every call, for the Calls page", () => {
  it("lists them in the same order as bookedCalls, past its limit, with the company the report found", async () => {
    const { db, book, booking } = await orgDb();
    const at = (h: number) => new Date(NOW.getTime() + h * 3_600_000).toISOString();
    // One batch: a write of its own for each takes seconds on a slow disk.
    await db.batch(Array.from({ length: 105 }, (_, i) => booking(`old${i + 1}`, at(-24 * (i + 1)), "Old")), "write");
    await book("later", at(48), "Later");
    await book("soon", at(24), "Soon");
    await book("off", at(30), "Off");
    await db.execute({ sql: "UPDATE bookings SET cancelled_at = ? WHERE id = 'off'", args: [NOW.toISOString()] });
    await db.execute({ sql: "INSERT INTO reports (id, booking_id, status, content, created_at, updated_at) VALUES ('r1', 'soon', 'ready', ?, 'x', 'x')", args: [JSON.stringify({ company: { name: "Ridge Roofing" } })] });
    const { upcoming, past } = await allCalls(db, NOW);
    expect(upcoming.map((c) => [c.bookingId, c.company, c.report?.status])).toEqual([["soon", "Ridge Roofing", "ready"], ["later", null, undefined]]);
    expect(past).toHaveLength(106);
    expect(past.slice(0, 2).map((c) => c.bookingId)).toEqual(["off", "old1"]);
  });
});

describe("pages of calls", () => {
  it("holds as many cards as the list asks for", () => {
    const cards = Array.from({ length: 26 }, (_, i) => i + 1);
    expect(pageOf(cards, "2", 12)).toMatchObject({ page: 2, pages: 3, from: 13, to: 24, total: 26 });
    expect(pageOf(cards, "3", 12).rows).toEqual([25, 26]);
  });
});

describe("adding a bot", () => {
  const env = { PREPWON_API_URL: "https://api.example" };
  const answer = (body: object, status = 200) => vi.fn(async () => Response.json(body, { status }));

  it("asks the API server with the rep's cookie", async () => {
    const ok = answer({ status: "scheduled", note: null });
    expect(await addBot("org_1", "bk 1", "c=1", env, ok)).toEqual({ ok: true });
    expect(ok).toHaveBeenCalledWith(
      "https://api.example/orgs/org_1/bookings/bk%201/bot",
      expect.objectContaining({ method: "POST", headers: { cookie: "c=1" } }),
    );
  });

  it("says why no bot was added", async () => {
    expect(await addBot("o", "b", null, env, answer({ error: "no_link", message: "No link." }, 409))).toEqual({ error: "No link." });
    expect(await addBot("o", "b", null, env, answer({ status: "no_bot", note: "Minutes used up." }))).toEqual({ error: "Minutes used up." });
    expect(await addBot("o", "b", null, env, answer({ error: "over", message: "This meeting is over." }, 409))).toEqual({ error: "This meeting is over." });
    expect(await addBot("o", "b", null, env, answer({ error: "x", message: "internal detail" }, 500))).toEqual({ error: "The bot could not be added. Try again in a moment." });
  });

  it("asks for calls to be removed or put back, and says when it could not", async () => {
    const ok = answer({ ok: true });
    expect(await removeCalls("org_1", ["a", "b"], { notSales: true }, "c=1", env, ok)).toEqual({ ok: true });
    expect(ok).toHaveBeenCalledWith(
      "https://api.example/orgs/org_1/bookings/remove",
      expect.objectContaining({ method: "POST", body: JSON.stringify({ ids: ["a", "b"], notSales: true }) }),
    );
    expect(await removeCalls("o", ["a"], {}, null, env, answer({ error: "calendar_failed" }, 502))).toEqual({ error: "This could not be removed. Try again in a moment." });
    expect(await removeCalls("o", ["a"], { undo: true }, null, env, answer({}, 502))).toEqual({ error: "This could not be undone. Try again in a moment." });
  });

  it("sets how a call is recorded, and says when it could not", async () => {
    const off = answer({ status: "no_bot", note: "x" });
    expect(await setRecordBy("org_1", "bk 1", "off", "c=1", env, off)).toEqual({ ok: true });
    expect(off).toHaveBeenCalledWith("https://api.example/orgs/org_1/bookings/bk%201/record-by", expect.objectContaining({ method: "POST", body: '{"by":"none"}' }));
    expect(await setRecordBy("o", "b", "computer", null, env, answer({ error: "bot_failed" }, 502))).toEqual({ error: "The bot could not be taken off this call, so nothing changed. Try again in a moment." });
    expect(await setRecordBy("o", "b", "off", null, env, answer({ error: "over", message: "This meeting is over." }, 409))).toEqual({ error: "This meeting is over." });
    // The bot again can still end without one.
    expect(await setRecordBy("o", "b", "bot", null, env, answer({ status: "no_bot", note: "Minutes used up." }))).toEqual({ error: "Minutes used up." });
  });

  it("reads the rep's choice over the bot's state", async () => {
    const { db, book } = await orgDb();
    for (const [id, by] of [["pc", "computer"], ["off", "none"], ["bot", null]] as const) {
      await book(id, "2026-12-19T15:00:00Z", id);
      await db.execute({ sql: "UPDATE bookings SET record_by = ? WHERE id = ?", args: [by, id] });
    }
    const states = Object.fromEntries((await allCalls(db, NOW)).upcoming.map((c) => [c.bookingId, rowBot(c).state]));
    expect(states).toEqual({ pc: "computer", off: "off", bot: "none" });
  });

  it("draws each bot state", () => {
    const call = (status?: "pending" | "scheduled" | "no_bot" | "failed") =>
      rowBot({ bot: status ? { callId: "c", status, joinAt: "2026-12-17T12:00:00Z", note: null } : null } as never);
    expect([call(), call("no_bot"), call("pending"), call("failed")].map((b) => b.state)).toEqual(["none", "none", "setup", "failed"]);
    expect(call("scheduled")).toEqual({ state: "on", joinAt: "2026-12-17T12:00:00Z" });
  });
});
