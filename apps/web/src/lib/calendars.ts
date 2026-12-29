/**
 * Reps' own calendars. The API server signs each rep in to Google or Outlook,
 * hands the calendar to the meeting-bot service and decides which meetings get
 * a bot; the web app lists, connects and removes them through it.
 */
export type CalendarPlatform = "google_calendar" | "microsoft_outlook";

export interface ConnectedCalendar {
  id: string;
  userId: string;
  /** Whether it belongs to the signed-in person; an owner also sees the team's. */
  mine: boolean;
  platform: CalendarPlatform;
  email: string | null;
  /** The meeting-bot service's word for it: connected or disconnected. */
  status: string;
}

export interface CalendarsView {
  /** The calendars this server can sign in to. */
  platforms: CalendarPlatform[];
  calendars: ConnectedCalendar[];
}

export type SkipReason = "skipped" | "not_sales" | "deleted" | "cancelled" | "past" | "no_link" | "declined" | "guest_declined" | "internal_only" | "not_tagged" | "rule_off" | "on_computer" | "not_recorded";

export interface CalendarEvent {
  id: string;
  title: string;
  startAt: string;
  endAt: string;
  meetingUrl: string | null;
  guests: { email: string; name: string | null }[];
  decision: { record: true } | { record: false; reason: SkipReason };
  bot: "scheduled" | "failed" | null;
  /** The recurring series it belongs to, or null for a one-off meeting. */
  seriesId: string | null;
  /** Whether the rep skipped this meeting, or its whole series. */
  skipped: SkipScope | null;
  /** Whether it gets a report: the rep's mark, else Prepwon's guess (one company, a few guests, not a series). */
  salesCall: boolean;
  /** The rep's own mark, or null when Prepwon guessed. */
  salesMark: boolean | null;
  /** The connected calendar it is on (added by the web app, which lists several). */
  calendarId?: string;
}

/** What a rep skips: one meeting, or every meeting in its series. */
export type SkipScope = "event" | "series";

/** Whether the meeting is on with an outside guest, bot or not: it can be a sales call. */
export function happens(ev: CalendarEvent): boolean {
  return ev.decision.record || ["no_link", "not_sales", "on_computer", "not_recorded"].includes(ev.decision.reason);
}

export function isSkipScope(value: string): value is SkipScope {
  return value === "event" || value === "series";
}

/** Why a meeting gets no bot, in the rep's words. */
export const SKIP_LABEL: Record<SkipReason, string> = {
  skipped: "Skipped",
  not_sales: "Not a sales call",
  deleted: "Deleted",
  cancelled: "Cancelled",
  past: "Already over",
  no_link: "No meeting link",
  declined: "You declined",
  guest_declined: "Guest declined",
  internal_only: "Only your team",
  not_tagged: "Not turned on",
  rule_off: "Bots are off",
  on_computer: "Recorded on a computer",
  not_recorded: "Set to not be recorded",
};

export const PLATFORM_NAME: Record<CalendarPlatform, string> = {
  google_calendar: "Google Calendar",
  microsoft_outlook: "Outlook Calendar",
};

export function isPlatform(value: string): value is CalendarPlatform {
  return value === "google_calendar" || value === "microsoft_outlook";
}

