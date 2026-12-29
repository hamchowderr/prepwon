import { randomUUID } from 'node:crypto';
import type { RecallCalendar, RecallCalendarEvent } from '@prepwon/meetings';
import type { CalendarAuth } from '@prepwon/server/src/calendar/oauth.ts';
import type { CalendarRecall } from '@prepwon/server/src/calendar/service.ts';

import { type Business, BUSINESSES, emailOf, formOf } from './businesses.ts';

const HOUR = 3_600_000;

/** `hour` o'clock Pacific standard time, `days` working days from today. */
export function workday(now: Date, days: number, hour: number): Date {
  const at = new Date(now);
  at.setUTCHours(hour + 8, 0, 0, 0);
  for (let left = days; left > 0; ) {
    at.setUTCDate(at.getUTCDate() + 1);
    if (at.getUTCDay() % 6 !== 0) left--;
  }
  return at;
}

type Guest = { name: string; email: string };
type Plan = { /** What the invite says. */ text?: string; title: string; at: Date; minutes: number; guests: Guest[]; link?: boolean; series?: string };

const guestOf = (b: Business): Guest => ({ name: b.person, email: emailOf(b) });

/** The invite a booking tool sends, with what the owner wrote on the form. */
const inviteOf = (b: Business, owner: string) =>
  `What:\nIntro Call\n\nWho:\n${owner}\n\n${b.person}\n${emailOf(b)}\n\n${formOf(b).map((a) => `${a.question}:\n${a.answer}`).join('\n\n')}`;

/** The sales calls coming up, by business, then the meetings that are not sales calls. */
function plans(now: Date, owner: string): Plan[] {
  const own = owner.split('@')[1]!;
  const soon = new Date(Math.ceil((now.getTime() + 2 * HOUR) / (HOUR / 2)) * (HOUR / 2));
  const call = (i: number, at: Date, link = true): Plan => ({ title: `${BUSINESSES[i]!.company} and You: Intro Call`, at, minutes: 45, guests: [guestOf(BUSINESSES[i]!)], link, text: inviteOf(BUSINESSES[i]!, owner) });
  const team = [{ name: 'Sam Rivera', email: `sam@${own}` }];
  return [
    call(0, soon),
    call(1, workday(now, 1, 9)),
    call(2, workday(now, 1, 13)),
    call(3, workday(now, 2, 10)),
    call(4, workday(now, 3, 11), false),
    call(5, workday(now, 5, 14)),
    ...[1, 2, 3, 4, 5].map((d): Plan => ({ title: 'Team Standup', at: workday(now, d, 8), minutes: 15, guests: team, series: 'standup' })),
    { title: 'Builder Office Hours', at: workday(now, 2, 12), minutes: 60, series: 'office-hours', guests: ['ana', 'kofi', 'mei', 'jonas', 'ruth'].map((n) => ({ name: `${n[0]!.toUpperCase()}${n.slice(1)}`, email: `${n}@${n}-builds.example` })) },
    { title: 'Bookkeeper Check-In', at: workday(now, 3, 15), minutes: 30, guests: [{ name: 'Paula Grant', email: 'paula@grantbooks.example' }], series: 'books' },
    { title: 'Agency Panel Recording', at: workday(now, 4, 10), minutes: 60, guests: ['lena', 'omar', 'tess', 'vik'].map((n) => ({ name: `${n[0]!.toUpperCase()}${n.slice(1)}`, email: `${n}@${n}-studio.example` })) },
    { title: 'Focus Time', at: workday(now, 4, 13), minutes: 120, guests: [], link: false },
  ];
}

function toEvent(calendarId: string, owner: string, p: Plan, n: number): RecallCalendarEvent {
  const link = p.link === false ? null : `https://meet.google.com/pre-${String.fromCharCode(97 + n, 97 + n, 97 + n, 97 + n)}-vew`;
  return {
    id: `${calendarId}-${n}`,
    calendar_id: calendarId,
    start_time: p.at.toISOString(),
    end_time: new Date(p.at.getTime() + p.minutes * 60_000).toISOString(),
    meeting_url: link,
    meeting_platform: link && 'google_meet',
    is_deleted: false,
    raw: {
      summary: p.title,
      ...(p.text && { description: p.text }),
      ...(p.series && { recurringEventId: p.series }),
      attendees: [{ email: owner, self: true, responseStatus: 'accepted' }, ...p.guests.map((g) => ({ email: g.email, displayName: g.name, responseStatus: 'accepted' }))],
    },
    bots: [],
  };
}

/**
 * Stands in for Recall's calendars: each connected one holds the same made-up
 * weeks, dated from the day it was connected.
 */
export function exampleCalendars(ownerEmail: (userId: string) => Promise<string>, now: () => Date = () => new Date()): CalendarRecall & { callOff(calendarId: string, guest: string): void } {
  const calendars = new Map<string, { calendar: RecallCalendar; events: RecallCalendarEvent[] }>();
  const known = (id: string) => {
    const c = calendars.get(id);
    if (!c) throw new Error(`No calendar ${id}`);
    return c;
  };
  const eventOf = (id: string) => [...calendars.values()].flatMap((c) => c.events).find((e) => e.id === id)!;
  const recall = {
    async createCalendar({ platform, metadata }) {
      const owner = await ownerEmail(metadata?.user ?? '');
      const calendar: RecallCalendar = { id: randomUUID(), platform, platform_email: owner, status: 'connected', metadata };
      calendars.set(calendar.id, { calendar, events: plans(now(), owner).map((p, n) => toEvent(calendar.id, owner, p, n)) });
      return calendar;
    },
    updateCalendarToken: async (id) => known(id).calendar,
    getCalendar: async (id) => known(id).calendar,
    deleteCalendar: async (id) => void calendars.delete(id),
    listCalendarEvents: async (id, q) => known(id).events.filter((e) => !q?.startsAfter || e.end_time > q.startsAfter),
    async scheduleCalendarEventBot(eventId, key) {
      const e = eventOf(eventId);
      e.bots.push({ bot_id: randomUUID(), start_time: e.start_time, deduplication_key: key, meeting_url: e.meeting_url ?? '' });
      return e;
    },
    async deleteCalendarEventBot(eventId) {
      const e = eventOf(eventId);
      e.bots = [];
      return e;
    },
  } as CalendarRecall;
  return {
    ...recall,
    /** The guest cancels: the next sync finds the event cancelled, as Google reports it. */
    callOff(calendarId, guest) {
      for (const e of known(calendarId).events) if (JSON.stringify(e.raw).includes(guest)) e.raw = { ...(e.raw as object), status: 'cancelled' };
    },
  };
}

/** The provider's sign-in is the preview's own page, which says so and comes straight back. */
export const exampleCalendarAuth = (connectUrl: (tool: string, back: string) => string, callback: string): CalendarAuth => ({
  platforms: ['google_calendar', 'microsoft_outlook'],
  authUrl: (platform, state) => new URL(connectUrl(platform === 'google_calendar' ? 'Google Calendar' : 'Outlook Calendar', `${callback}?${new URLSearchParams({ state, code: 'preview' })}`)),
  refreshToken: async () => 'preview',
  client: () => ({ id: 'preview', secret: 'preview' }),
});
