import { describe, expect, it } from "vitest";
import { botsScheduled, meetingColor, toItems } from "@/lib/calendar-items";
import type { CalendarEvent } from "@/lib/calendars";

const ev = (over: Partial<CalendarEvent> = {}): CalendarEvent => ({
  id: "e1",
  title: "Intro call",
  startAt: "2026-12-19T15:00:00.000Z",
  endAt: "2026-12-19T15:30:00.000Z",
  meetingUrl: "https://meet.google.com/abc",
  guests: [{ email: "dana@ridge.example", name: "Dana" }],
  decision: { record: true },
  bot: "scheduled",
  seriesId: null,
  skipped: null,
  salesCall: true,
  salesMark: null,
  calendarId: "c1",
  ...over,
});

describe("meetingColor", () => {
  it("is green for a bot and a report, blue for a bot only", () => {
    expect(meetingColor(ev())).toBe("green");
    expect(meetingColor(ev({ salesCall: false }))).toBe("blue");
  });
  it("is red when the bot failed and gray with no bot or when skipped", () => {
    expect(meetingColor(ev({ bot: "failed" }))).toBe("red");
    expect(meetingColor(ev({ decision: { record: false, reason: "internal_only" }, salesCall: false }))).toBe("gray");
    expect(meetingColor(ev({ skipped: "event" }))).toBe("gray");
    const phone = { decision: { record: false, reason: "no_link" } as const, bot: null };
    expect(meetingColor(ev(phone))).toBe("purple");
    expect(meetingColor(ev({ ...phone, salesCall: false }))).toBe("gray");
    expect(meetingColor(ev({ ...phone, skipped: "event" }))).toBe("gray");
  });
});

describe("toItems", () => {
  it("keeps the meeting, gives each calendar's meeting its own id, and parses the times", () => {
    const [a, b] = toItems([ev(), ev({ calendarId: "c2" })]);
    expect(a?.id).toBe("c1:e1");
    expect(b?.id).toBe("c2:e1");
    expect(a?.start.toISOString()).toBe("2026-12-19T15:00:00.000Z");
    expect(a?.end.toISOString()).toBe("2026-12-19T15:30:00.000Z");
    expect(a?.meeting.title).toBe("Intro call");
  });
});

describe("botsScheduled", () => {
  it("counts meetings a bot will join, not skipped, failed or botless ones", () => {
    expect(
      botsScheduled([
        ev(),
        ev({ salesCall: false }),
        ev({ skipped: "series" }),
        ev({ bot: "failed" }),
        ev({ decision: { record: false, reason: "no_link" } }),
      ]),
    ).toBe(2);
  });
});
