import type { CalendarEvent as CalendarItem, EventColor } from "@/components/calendar-types";
import type { CalendarEvent } from "@/lib/calendars";

/** A synced meeting as the calendar draws it: the calendar's fields plus the meeting itself. */
export interface MeetingItem extends CalendarItem {
  meeting: CalendarEvent;
}

/** What a meeting's colour says: a report and a bot, a report only, a bot only, a failed bot, or neither. */
export function meetingColor(ev: CalendarEvent): EventColor {
  if (!ev.skipped && !ev.decision.record && ev.salesCall) return "purple";
  if (ev.skipped || !ev.decision.record) return "gray";
  if (ev.bot === "failed") return "red";
  return ev.salesCall ? "green" : "blue";
}

export function toItems(events: CalendarEvent[]): MeetingItem[] {
  return events.map((ev) => ({
    id: `${ev.calendarId ?? ""}:${ev.id}`,
    title: ev.title,
    start: new Date(ev.startAt),
    end: new Date(ev.endAt),
    color: meetingColor(ev),
    meeting: ev,
  }));
}

/** Meetings a bot will join. */
export function botsScheduled(events: CalendarEvent[]): number {
  return events.filter((e) => e.decision.record && !e.skipped && e.bot !== "failed").length;
}

