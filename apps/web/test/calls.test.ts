import { join } from "node:path";
import { type ControlDb, openControlDb } from "@prepwon/db";
import { afterEach, describe, expect, it } from "vitest";
import { bookedCall, bookedCalls, nextCall, platformName } from "@/lib/server/calls";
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
      bot: { status: "scheduled", joinAt: "2026-12-17T11:29:00Z", note: null },
    });
    expect(upcoming[1]).toMatchObject({ report: { status: "researching", content: null }, bot: null });
    expect(past[0]!.report).toBeNull();

    expect((await nextCall(db, NOW))!.bookingId).toBe("soon");
    expect((await nextCall(db, new Date("2027-01-01T00:00:00Z")))!.bookingId).toBe("later");
    expect((await bookedCall(db, "old"))!.prospect.name).toBe("Olive Old");
    expect(await bookedCall(db, "missing")).toBeNull();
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
