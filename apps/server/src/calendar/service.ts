import { createHash, randomBytes, randomUUID } from 'node:crypto';

import type { Client } from '@libsql/client';
import type { ControlDb } from '@prepwon/db';
import {
  type CalendarPlatform,
  createBotBody,
  type Decision,
  decide,
  deduplicationKey,
  eventFacts,
  externalGuests,
  looksLikeSalesCall,
  type RecallCalendar,
  type RecallCalendarEvent,
  type RecallClient,
  type RecordRule,
  sameMeeting,
} from '@prepwon/meetings';

import { isPersonalEmail, readFormAnswers, readInvite } from '@prepwon/domain';
import { siteHost } from '../site.ts';

import { insertBooking } from '../bookings/insert.ts';
import type { UsageMeter } from '../usage/caps.ts';
import type { Notify } from '../notices/store.ts';
import type { CalendarAuth } from './oauth.ts';

export type CalendarRecall = Pick<
  RecallClient,
  'createCalendar' | 'updateCalendarToken' | 'getCalendar' | 'deleteCalendar' | 'listCalendarEvents' | 'scheduleCalendarEventBot' | 'deleteCalendarEventBot'
>;

export interface CalendarDeps {
  control: ControlDb;
  recall: CalendarRecall;
  auth: CalendarAuth;
  publicUrl: string;
  /** Told about each booking a calendar event makes, moves or cancels: starts its report, or moves or stops its bot. */
  bookings?: {
    created: (orgId: string, bookingId: string) => void;
    changed: (orgId: string, bookingId: string, change: 'moved' | 'cancelled') => void;
  };
  /** Tells a rep their calendar disconnected. */
  notify?: Notify;
  /** Monthly caps: no new bot past the company's notetaker minutes. */
  usage?: Pick<UsageMeter, 'check'>;
  now?: () => Date;
}

/** Why a sales call gets no bot when its rep records it another way. */
type NoBotChoice = 'on_computer' | 'not_recorded';
const choiceOf = (recordBy: unknown): NoBotChoice | null => (recordBy === 'computer' ? 'on_computer' : recordBy === 'none' ? 'not_recorded' : null);

/** Skip reasons that mean the meeting is off, so its booking is cancelled. */
const CALLED_OFF = new Set(['deleted', 'cancelled', 'declined', 'guest_declined']);

/** A sign-in started more than this long ago is refused. */
export const CONNECT_TTL_MS = 10 * 60_000;

export interface Calendar {
  id: string;
  userId: string;
  platform: CalendarPlatform;
  email: string | null;
  status: string;
}

export interface UpcomingEvent {
  id: string;
  title: string;
  startAt: string;
  endAt: string;
  meetingUrl: string | null;
  guests: { email: string; name: string | null }[];
  /** Whether the rule gives it a bot, and why not. */
  decision: Decision;
  bot: 'scheduled' | 'failed' | null;
  /** The recurring series it belongs to, or null. */
  seriesId: string | null;
  /** Whether the rep skipped this meeting, or its whole series. */
  skipped: SkipScope | null;
  /** Whether it gets a report: the rep's mark, else the guess from its guests. */
  salesCall: boolean;
  /** The rep's own mark, or null when Prepwon guessed. */
  salesMark: boolean | null;
}

/** What a rep skips: one meeting, or every meeting in its recurring series. */
export type SkipScope = 'event' | 'series';

export interface SyncResult {
  scheduled: number;
  removed: number;
  booked: number;
  /** New bookings made from calendar events. */
  created: number;
  skipped: Record<string, number>;
}

const sha256 = (t: string) => createHash('sha256').update(t).digest('hex');
const toCalendar = (r: Record<string, unknown>): Calendar => ({
  id: String(r.id),
  userId: String(r.user_id),
  platform: r.platform as CalendarPlatform,
  email: r.email == null ? null : String(r.email),
  status: String(r.status),
});

/**
 * Reps connect their own Google or Outlook calendar; Recall Calendar V2 syncs it
 * and Prepwon decides which events get a meeting bot
 * (https://docs.recall.ai/docs/scheduling-guide): a future meeting with a link
 * and a guest from outside the org, that the rep has not declined and that is a sales
 * call, or that the rep asked for a bot on.
 */
export function calendarService(deps: CalendarDeps) {
  const now = deps.now ?? (() => new Date());
  const syncing = new Map<string, Promise<unknown>>();
  /** Calendars read in full since this server started, so a changed rule reaches meetings that did not change. */
  const readInFull = new Set<string>();

  /** The rule for a calendar: guests from the rep's own domain or the org's website count as internal. */
  async function ruleFor(orgId: string, owner: string | null): Promise<RecordRule> {
    const site = (await deps.control.getOrg(orgId))?.website;
    const domains = [owner?.split('@')[1], site ? siteHost(site) : undefined];
    return { kind: 'external', tag: '[notetaker]', internalDomains: [...new Set(domains.filter((d): d is string => !!d).map((d) => d.toLowerCase()))] };
  }

  async function skipsOf(db: Client, calendarId: string): Promise<Set<string>> {
    const { rows } = await db.execute({ sql: 'SELECT key FROM calendar_skips WHERE calendar_id = ?', args: [calendarId] });
    return new Set(rows.map((r) => String(r.key)));
  }

  /** Whether the rep skipped this event, or the series it belongs to. */
  function skipOf(skips: Set<string>, ev: RecallCalendarEvent, seriesId: string | null): SkipScope | null {
    if (skips.has(`event:${ev.id}`)) return 'event';
    return seriesId && skips.has(`series:${seriesId}`) ? 'series' : null;
  }

  /** Whether the meeting is on and has an outside guest, bot or not: these can be sales calls. */
  const happens = (d: Decision) => d.record || ['no_link', 'not_sales', 'on_computer', 'not_recorded'].includes(d.reason);

  /** What is already known about a calendar's meetings. */
  interface Known {
    skips: Set<string>;
    marks: Map<string, { sales: boolean; bot: boolean }>;
    /** Events whose booking was not made from them: another rep's calendar made it. */
    sharedBooking: Set<string>;
    notSalesGuests: Set<string>;
    /** Events whose rep chose another way to record than the bot. */
    chosen: Map<string, NoBotChoice>;
  }

  async function knownOf(db: Client, calendarId: string): Promise<Known> {
    const [skips, marks, shared, guests, chosen] = await Promise.all([
      skipsOf(db, calendarId),
      db.execute({ sql: 'SELECT event_id, sales, bot FROM calendar_marks WHERE calendar_id = ?', args: [calendarId] }),
      db.execute({
        sql: `SELECT k.event_id FROM calendar_bots k JOIN bookings b ON b.id = k.booking_id
              WHERE k.calendar_id = ? AND b.booking_key IS NOT 'calendar:' || k.event_id`,
        args: [calendarId],
      }),
      db.execute('SELECT email FROM not_sales_guests'),
      db.execute({
        sql: 'SELECT k.event_id, b.record_by FROM calendar_bots k JOIN bookings b ON b.id = k.booking_id WHERE k.calendar_id = ? AND b.record_by IS NOT NULL',
        args: [calendarId],
      }),
    ]);
    return {
      skips,
      marks: new Map(marks.rows.map((r) => [String(r.event_id), { sales: Number(r.sales) === 1, bot: Number(r.bot) === 1 }])),
      sharedBooking: new Set(shared.rows.map((r) => String(r.event_id))),
      notSalesGuests: new Set(guests.rows.map((r) => String(r.email))),
      chosen: new Map(chosen.rows.map((r) => [String(r.event_id), choiceOf(r.record_by)!])),
    };
  }

  /** Whether the invite alone reads like a sales call. */
  function guessOf(ev: RecallCalendarEvent, owner: string | null, rule: RecordRule): boolean {
    const facts = eventFacts(ev, owner);
    return looksLikeSalesCall(facts, externalGuests(facts, rule.internalDomains), isPersonalEmail);
  }

  /** Whether a meeting is a sales call: the rep's mark, else yes when it shares another event's booking, else the guess, unless a rep ruled its guests out. */
  function salesCallOf(ev: RecallCalendarEvent, owner: string | null, rule: RecordRule, known: Known): boolean {
    const mark = known.marks.get(ev.id);
    if (mark) return mark.sales;
    if (known.sharedBooking.has(ev.id)) return true;
    const guests = externalGuests(eventFacts(ev, owner), rule.internalDomains);
    if (guests.length > 0 && guests.every((g) => known.notSalesGuests.has(g.email))) return false;
    return guessOf(ev, owner, rule);
  }

  /** The rule's decision, unless the rep skipped the meeting, it is no sales call and the rep did not ask for a bot, or the rep records it another way. */
  function decision(ev: RecallCalendarEvent, owner: string | null, rule: RecordRule, known: Known): Decision {
    const d = decide(ev, owner, rule, now().getTime());
    if (happens(d) && skipOf(known.skips, ev, eventFacts(ev, owner).seriesId)) return { record: false, reason: 'skipped' };
    if (!d.record) return d;
    if (!salesCallOf(ev, owner, rule, known)) return known.marks.get(ev.id)?.bot ? d : { record: false, reason: 'not_sales' };
    const chosen = known.chosen.get(ev.id);
    return chosen ? { record: false, reason: chosen } : d;
  }

  /** A booking whose call already has a bot for this meeting. */
  async function bookedBot(db: Client, meetingUrl: string, startAt: string): Promise<boolean> {
    const at = Date.parse(startAt);
    const { rows } = await db.execute({
      sql: `SELECT b.meeting_url, b.starts_at FROM bookings b JOIN calls c ON c.booking_id = b.id
            WHERE c.status IN ('pending', 'scheduled') AND b.starts_at BETWEEN ? AND ?`,
      args: [new Date(at - 120_000).toISOString(), new Date(at + 120_000).toISOString()],
    });
    return rows.some((r) => sameMeeting({ url: String(r.meeting_url), at: Date.parse(String(r.starts_at)) }, { url: meetingUrl, at }));
  }

  /**
   * Cancels a booking whose calendar event was called off; its bot is removed with the event.
   * With `why`, the meeting is still on but is no call of ours: its booking stops and leaves the lists.
   */
  async function cancelBooking(db: Client, orgId: string, bookingId: string, why: 'not_sales' | 'skipped' | null = null) {
    if (why) await db.execute({ sql: 'UPDATE bookings SET hidden = ? WHERE id = ? AND hidden IS NULL', args: [why, bookingId] });
    const { rowsAffected } = await db.execute({
      sql: 'UPDATE bookings SET cancelled_at = ? WHERE id = ? AND cancelled_at IS NULL',
      args: [now().toISOString(), bookingId],
    });
    if (rowsAffected) deps.bookings?.changed(orgId, bookingId, 'cancelled');
  }

  /** Follows the event's new time or link on its booking. */
  async function moveBooking(db: Client, orgId: string, bookingId: string, meetingUrl: string, startAt: string) {
    const startsAt = new Date(startAt).toISOString();
    const { rowsAffected } = await db.execute({
      sql: `UPDATE bookings SET starts_at = ?, meeting_url = ?, cancelled_at = NULL, hidden = NULL
            WHERE id = ? AND (starts_at IS NOT ? OR meeting_url IS NOT ? OR cancelled_at IS NOT NULL)`,
      args: [startsAt, meetingUrl, bookingId, startsAt, meetingUrl],
    });
    if (rowsAffected) deps.bookings?.changed(orgId, bookingId, 'moved');
  }

  /** A booking already made with one of the event's guests at the same time, or for the same meeting. */
  async function bookingLike(db: Client, ev: RecallCalendarEvent, guests: { email: string }[], meetingUrl: string): Promise<{ id: string; chosen: NoBotChoice | null } | null> {
    const at = Date.parse(ev.start_time);
    const { rows } = await db.execute({
      sql: `SELECT id, prospect_email, meeting_url, starts_at, record_by FROM bookings
            WHERE cancelled_at IS NULL AND starts_at BETWEEN ? AND ?`,
      args: [new Date(at - 120_000).toISOString(), new Date(at + 120_000).toISOString()],
    });
    const emails = new Set(guests.map((g) => g.email.toLowerCase()));
    const match = rows.find(
      (r) => emails.has(String(r.prospect_email).toLowerCase()) || (meetingUrl && sameMeeting({ url: String(r.meeting_url), at: Date.parse(String(r.starts_at)) }, { url: meetingUrl, at })),
    );
    return match ? { id: String(match.id), chosen: choiceOf(match.record_by) } : null;
  }

  /**
   * The booking this event is: one another calendar made with one of its guests at the
   * same time (or for the same meeting), else a new booking made from the event.
   * The invite's own answers name the guest and their website; else the website
   * is the guest's email domain, or none for a personal email (the report then
   * asks for it on the call).
   */
  async function bookingFor(
    db: Client,
    orgId: string,
    ev: RecallCalendarEvent,
    guests: { email: string; name: string | null }[],
    guest: { email: string; name: string | null },
    meetingUrl: string,
    ownDomains: string[],
  ): Promise<{ id: string; created: boolean } | null> {
    const match = await bookingLike(db, ev, guests, meetingUrl);
    if (match) return { id: match.id, created: false };
    const email = guest.email.toLowerCase();
    const invite = readInvite(eventFacts(ev, null).details, email, ownDomains);
    const id = await insertBooking(
      db,
      {
        prospectEmail: email,
        prospectName: guest.name?.trim() || invite.name || email.split('@')[0]!,
        website: invite.website ?? (isPersonalEmail(email) ? '' : `https://${email.split('@')[1]}`),
        meetingUrl,
        startAt: ev.start_time,
      },
      `calendar:${ev.id}`,
      now,
    );
    if (!id) {
      const existing = (await db.execute({ sql: 'SELECT id FROM bookings WHERE booking_key = ?', args: [`calendar:${ev.id}`] })).rows[0];
      return existing ? { id: String(existing.id), created: false } : null;
    }
    deps.bookings?.created(orgId, id);
    return { id, created: true };
  }

  /**
   * Keeps what the prospect wrote on the booking form with the booking. The event a
   * booking was made from also changes or clears it; another event only fills it in.
   */
  async function saveFormAnswers(db: Client, calendarId: string, events: RecallCalendarEvent[]) {
    const { rows } = await db.execute({ sql: 'SELECT event_id, booking_id FROM calendar_bots WHERE calendar_id = ? AND booking_id IS NOT NULL', args: [calendarId] });
    const booked = new Map(rows.map((r) => [String(r.event_id), String(r.booking_id)]));
    for (const ev of events) {
      const bookingId = booked.get(ev.id);
      if (!bookingId || ev.is_deleted) continue;
      const answers = readFormAnswers(eventFacts(ev, null).description);
      const json = answers.length ? JSON.stringify(answers) : null;
      await db.execute({
        sql: 'UPDATE bookings SET form_answers = ? WHERE id = ? AND form_answers IS NOT ? AND (booking_key = ? OR form_answers IS NULL)',
        args: [json, bookingId, json, `calendar:${ev.id}`],
      });
    }
  }

  /** The skip key of an upcoming event on this calendar, or null when there is no such event or series. */
  async function skipKey(calendar: Calendar, eventId: string, scope: SkipScope): Promise<string | null> {
    const events = await deps.recall.listCalendarEvents(calendar.id, { startsAfter: now().toISOString() });
    const ev = events.find((e) => e.id === eventId && !e.is_deleted);
    if (!ev) return null;
    if (scope === 'event') return `event:${ev.id}`;
    const series = eventFacts(ev, calendar.email?.toLowerCase() ?? null).seriesId;
    return series ? `series:${series}` : null;
  }

  async function runSync(orgId: string, calendarId: string, updatedSince?: string): Promise<SyncResult> {
    const result: SyncResult = { scheduled: 0, removed: 0, booked: 0, created: 0, skipped: {} };
    const db = await deps.control.openOrgDb(orgId);
    const calendar = await deps.recall.getCalendar(calendarId);
    await db.execute({ sql: 'UPDATE calendars SET status = ?, email = ?, updated_at = ? WHERE id = ?', args: [calendar.status, calendar.platform_email, now().toISOString(), calendarId] });
    const owner = calendar.platform_email?.toLowerCase() ?? null;
    const rule = await ruleFor(orgId, owner);
    const org = await deps.control.getOrg(orgId);
    const events = [...(await deps.recall.listCalendarEvents(calendarId, { updatedSince }))].sort((a, b) => a.start_time.localeCompare(b.start_time));
    const known = await knownOf(db, calendarId);

    for (const ev of events) {
      let d = decision(ev, owner, rule, known);
      const mine = (await db.execute({ sql: 'SELECT * FROM calendar_bots WHERE event_id = ?', args: [ev.id] })).rows[0];
      const set = (id: string, fields: Record<string, unknown>) => {
        const keys = Object.keys(fields);
        return db.execute({
          sql: `UPDATE calendar_bots SET ${keys.map((k) => `${k} = ?`).join(', ')}, updated_at = ? WHERE id = ?`,
          args: [...keys.map((k) => fields[k] as string | null), now().toISOString(), id],
        });
      };

      if (mine && mine.ends_at !== ev.end_time) await set(String(mine.id), { ends_at: ev.end_time });

      // Not tied to its booking yet, as on a teammate's calendar: how that call is recorded holds here too.
      if (d.record && mine?.booking_id == null) {
        const chosen = (await bookingLike(db, ev, externalGuests(eventFacts(ev, owner), rule.internalDomains), ev.meeting_url!))?.chosen;
        if (chosen) d = { record: false, reason: chosen };
      }

      const sales = happens(d) && salesCallOf(ev, owner, rule, known);
      /** A booking that follows this event back on: made from it, or ruled out here before. One another event made stays as that event left it. */
      const comesBack = async (bookingId: string) =>
        !!(await db.execute({ sql: 'SELECT 1 FROM bookings WHERE id = ? AND (booking_key = ? OR hidden IS NOT NULL)', args: [bookingId, `calendar:${ev.id}`] })).rows[0];

      if (!d.record) {
        result.skipped[d.reason] = (result.skipped[d.reason] ?? 0) + 1;
        if (mine?.status === 'scheduled') {
          // Recall unschedules the bots of deleted events itself.
          if (!ev.is_deleted) await deps.recall.deleteCalendarEventBot(ev.id);
          await set(String(mine.id), { status: 'removed', note: null });
          result.removed++;
        }
        if (mine?.booking_id != null && CALLED_OFF.has(d.reason)) await cancelBooking(db, orgId, String(mine.booking_id));
        // A skipped meeting keeps a booking another event made; one made from this event goes.
        if (mine?.booking_id != null && d.reason === 'skipped') {
          const made = await db.execute({ sql: 'SELECT 1 FROM bookings WHERE id = ? AND booking_key = ?', args: [String(mine.booking_id), `calendar:${ev.id}`] });
          if (made.rows[0]) await cancelBooking(db, orgId, String(mine.booking_id), 'skipped');
        }
        if (mine?.booking_id != null && d.reason === 'not_sales') await cancelBooking(db, orgId, String(mine.booking_id), 'not_sales');
        // A phone or in-person sales call, or one the rep records another way: no bot, but its booking and report all the same.
        if (d.reason === 'no_link' || d.reason === 'on_computer' || d.reason === 'not_recorded') {
          const url = d.reason === 'no_link' ? '' : ev.meeting_url!;
          const moved = !!url && !!mine && (mine.starts_at !== ev.start_time || mine.meeting_url !== url);
          if (moved) await set(String(mine.id), { starts_at: ev.start_time, meeting_url: url });
          const linked = mine?.booking_id == null ? null : String(mine.booking_id);
          if (linked && !sales) await cancelBooking(db, orgId, linked, 'not_sales');
          else if (linked && (moved || (await comesBack(linked)))) await moveBooking(db, orgId, linked, url, ev.start_time);
          const guests = externalGuests(eventFacts(ev, owner), rule.internalDomains);
          if (!linked && sales && guests[0]) {
            const booking = await bookingFor(db, orgId, ev, guests, guests[0], url, rule.internalDomains);
            if (booking) {
              const at = now().toISOString();
              // The row ties the booking to this event and its rep; 'removed' means no bot.
              await db.execute({
                sql: `INSERT INTO calendar_bots (id, event_id, calendar_id, status, meeting_url, starts_at, ends_at, booking_id, created_at, updated_at)
                      VALUES (?, ?, ?, 'removed', ?, ?, ?, ?, ?, ?)
                      ON CONFLICT (event_id) DO UPDATE SET booking_id = excluded.booking_id, starts_at = excluded.starts_at, updated_at = excluded.updated_at`,
                args: [randomUUID(), ev.id, calendarId, url || null, ev.start_time, ev.end_time, booking.id, at, at],
              });
              if (booking.created) result.created++;
            }
          }
        }
        continue;
      }
      const meetingUrl = ev.meeting_url!;
      if (mine?.status === 'scheduled' && mine.meeting_url === meetingUrl && mine.starts_at === ev.start_time) {
        // The bot stands; the booking still follows whether this is a sales call.
        const linked = mine.booking_id == null ? null : String(mine.booking_id);
        if (linked && !sales) await cancelBooking(db, orgId, linked, 'not_sales');
        else if (linked && (await comesBack(linked))) await moveBooking(db, orgId, linked, meetingUrl, ev.start_time);
        else if (!linked && sales) {
          const guests = externalGuests(eventFacts(ev, owner), rule.internalDomains);
          if (guests[0]) {
            const booking = await bookingFor(db, orgId, ev, guests, guests[0], meetingUrl, rule.internalDomains);
            if (booking) await set(String(mine.id), { booking_id: booking.id });
            if (booking?.created) result.created++;
          }
        }
        continue;
      }
      if (!mine && (await bookedBot(db, meetingUrl, ev.start_time))) {
        result.booked++;
        continue;
      }
      const guests = externalGuests(eventFacts(ev, owner), rule.internalDomains);

      const id = mine ? String(mine.id) : randomUUID();
      if (!mine) {
        const at = now().toISOString();
        await db.execute({
          sql: `INSERT INTO calendar_bots (id, event_id, calendar_id, status, meeting_url, starts_at, ends_at, created_at, updated_at)
                VALUES (?, ?, ?, 'pending', ?, ?, ?, ?, ?)`,
          args: [id, ev.id, calendarId, meetingUrl, ev.start_time, ev.end_time, at, at],
        });
      }
      const secret = randomBytes(24).toString('base64url');
      const guest = guests[0];
      // Recall fills meeting_url and join_at from the event.
      const { meeting_url: _url, join_at: _at, ...botConfig } = createBotBody({
        meetingUrl,
        botName: `${org?.name ?? 'Prepwon'} Notetaker`,
        joinAt: new Date(ev.start_time),
        transcriptWebhookUrl: `${deps.publicUrl}/orgs/${orgId}/calls/${id}/transcript?token=${secret}`,
        metadata: { org: orgId, calendar_bot: id, ...(guest && { guest: guest.email }) },
      });
      // A new bot counts against the company's monthly notetaker minutes; moving one it has does not.
      const cap = mine?.status === 'scheduled' ? null : await deps.usage?.check(orgId, 'bot_minutes');
      if (cap) await set(id, { status: 'failed', note: cap.message });
      else {
        try {
          const key = deduplicationKey(ev);
          const updated = await deps.recall.scheduleCalendarEventBot(ev.id, key, botConfig);
          const bot = [...updated.bots].reverse().find((b) => b.deduplication_key === key) ?? updated.bots.at(-1);
          await set(id, { status: 'scheduled', bot_id: bot?.bot_id ?? null, meeting_url: meetingUrl, starts_at: ev.start_time, hook_secret: sha256(secret), note: null });
          result.scheduled++;
        } catch (error) {
          console.warn(`[CALENDAR] bot not scheduled for event ${ev.id}: ${error instanceof Error ? error.message : String(error)}`);
          await set(id, { status: 'failed', note: 'The meeting bot could not be scheduled.' });
        }
      }
      // After the bot, so the booking's workflow finds it and shares it instead of sending a second one.
      const linked = mine?.booking_id == null ? null : String(mine.booking_id);
      if (linked && !sales) await cancelBooking(db, orgId, linked, 'not_sales');
      else if (linked) await moveBooking(db, orgId, linked, meetingUrl, ev.start_time);
      else if (guest && sales) {
        const booking = await bookingFor(db, orgId, ev, guests, guest, meetingUrl, rule.internalDomains);
        if (booking) await set(id, { booking_id: booking.id });
        if (booking?.created) result.created++;
      }
    }
    await saveFormAnswers(db, calendarId, events);
    return result;
  }

  return {
    platforms: deps.auth.platforms,

    /** Starts a rep's sign-in: stores the state's hash and verifier, and returns where to send them. */
    async connect(orgId: string, userId: string, platform: CalendarPlatform): Promise<URL> {
      const secret = randomBytes(32).toString('base64url');
      const state = `${orgId}.${secret}`;
      const verifier = randomBytes(32).toString('base64url');
      const db = await deps.control.openOrgDb(orgId);
      await db.execute({ sql: 'DELETE FROM calendar_connects WHERE created_at < ?', args: [new Date(now().getTime() - CONNECT_TTL_MS).toISOString()] });
      await db.execute({
        sql: 'INSERT INTO calendar_connects (state_hash, user_id, platform, verifier, created_at) VALUES (?, ?, ?, ?, ?)',
        args: [sha256(state), userId, platform, verifier, now().toISOString()],
      });
      return deps.auth.authUrl(platform, state, verifier);
    },

    /**
     * The provider's answer. The state is used once, only within ten minutes and only by
     * the person who started the sign-in: a sign-in link sent to someone else must not
     * put their calendar in the sender's company.
     * A calendar the rep already connected gets the new token instead of a second calendar.
     */
    async callback(state: string, code: string, signedInAs: string): Promise<{ orgId: string; calendar: Calendar } | null> {
      const orgId = state.split('.')[0] ?? '';
      if (!orgId || !(await deps.control.getOrg(orgId))) return null;
      const db = await deps.control.openOrgDb(orgId);
      const { rows } = await db.execute({ sql: 'DELETE FROM calendar_connects WHERE state_hash = ? AND user_id = ? RETURNING *', args: [sha256(state), signedInAs] });
      const pending = rows[0];
      if (!pending || now().getTime() - Date.parse(String(pending.created_at)) > CONNECT_TTL_MS) return null;
      const userId = String(pending.user_id);
      const platform = pending.platform as CalendarPlatform;

      const refreshToken = await deps.auth.refreshToken(platform, code, String(pending.verifier));
      const client = deps.auth.client(platform);
      let calendar: RecallCalendar = await deps.recall.createCalendar({
        platform,
        oauthClientId: client.id,
        oauthClientSecret: client.secret,
        oauthRefreshToken: refreshToken,
        metadata: { org: orgId, user: userId },
      });
      // Recall does not deduplicate calendars: keep the rep's existing one for the same mailbox.
      const existing = calendar.platform_email
        ? (await db.execute({ sql: 'SELECT * FROM calendars WHERE user_id = ? AND platform = ? AND lower(email) = lower(?)', args: [userId, platform, calendar.platform_email] })).rows[0]
        : undefined;
      if (existing) {
        await deps.recall.deleteCalendar(calendar.id);
        calendar = await deps.recall.updateCalendarToken(String(existing.id), refreshToken);
      }
      const at = now().toISOString();
      await db.execute({
        sql: `INSERT INTO calendars (id, user_id, platform, email, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)
              ON CONFLICT (id) DO UPDATE SET email = excluded.email, status = excluded.status, updated_at = excluded.updated_at`,
        args: [calendar.id, userId, platform, calendar.platform_email, calendar.status, at, at],
      });
      return { orgId, calendar: { id: calendar.id, userId, platform, email: calendar.platform_email, status: calendar.status } };
    },

    /** A rep's calendars; every calendar in the org for `null`. */
    async list(orgId: string, userId: string | null): Promise<Calendar[]> {
      const db = await deps.control.openOrgDb(orgId);
      const { rows } = await db.execute(
        userId ? { sql: 'SELECT * FROM calendars WHERE user_id = ? ORDER BY created_at', args: [userId] } : 'SELECT * FROM calendars ORDER BY created_at',
      );
      return rows.map(toCalendar);
    },

    async get(orgId: string, calendarId: string): Promise<Calendar | null> {
      const db = await deps.control.openOrgDb(orgId);
      const r = (await db.execute({ sql: 'SELECT * FROM calendars WHERE id = ?', args: [calendarId] })).rows[0];
      return r ? toCalendar(r) : null;
    },

    /** Disconnects the calendar in Recall, which unschedules its events' bots, and forgets it. */
    async remove(orgId: string, calendarId: string): Promise<void> {
      await deps.recall.deleteCalendar(calendarId);
      const db = await deps.control.openOrgDb(orgId);
      await db.execute({ sql: 'DELETE FROM calendars WHERE id = ?', args: [calendarId] });
      await db.execute({ sql: "UPDATE calendar_bots SET status = 'removed', updated_at = ? WHERE calendar_id = ? AND status = 'scheduled'", args: [now().toISOString(), calendarId] });
    },

    /** The calendar's upcoming events, with whether each gets a bot. */
    async upcoming(orgId: string, calendar: Calendar): Promise<UpcomingEvent[]> {
      const db = await deps.control.openOrgDb(orgId);
      const owner = calendar.email?.toLowerCase() ?? null;
      const [rule, events, { rows }, known] = await Promise.all([
        ruleFor(orgId, owner),
        deps.recall.listCalendarEvents(calendar.id, { startsAfter: now().toISOString() }),
        db.execute({ sql: "SELECT event_id, status FROM calendar_bots WHERE calendar_id = ? AND status IN ('scheduled', 'failed')", args: [calendar.id] }),
        knownOf(db, calendar.id),
      ]);
      const bots = new Map(rows.map((r) => [String(r.event_id), r.status as 'scheduled' | 'failed']));
      return events
        .filter((ev) => !ev.is_deleted)
        .sort((a, b) => a.start_time.localeCompare(b.start_time))
        .map((ev) => {
          const facts = eventFacts(ev, owner);
          const d = decision(ev, owner, rule, known);
          return {
            id: ev.id,
            title: facts.title,
            startAt: ev.start_time,
            endAt: ev.end_time,
            meetingUrl: ev.meeting_url,
            guests: facts.guests,
            decision: d,
            bot: bots.get(ev.id) ?? null,
            seriesId: facts.seriesId,
            skipped: skipOf(known.skips, ev, facts.seriesId),
            salesCall: happens(d) && salesCallOf(ev, owner, rule, known),
            salesMark: known.marks.get(ev.id)?.sales ?? null,
          };
        });
    },

    /**
     * Skips one meeting, or its whole series, then syncs so its bot is removed
     * (and a booking made only from the event is cancelled). Later meetings of
     * a skipped series are skipped as they sync.
     */
    async skip(orgId: string, calendar: Calendar, eventId: string, scope: SkipScope): Promise<boolean> {
      const key = await skipKey(calendar, eventId, scope);
      if (!key) return false;
      const db = await deps.control.openOrgDb(orgId);
      await db.execute({ sql: 'INSERT OR IGNORE INTO calendar_skips (calendar_id, key, created_at) VALUES (?, ?, ?)', args: [calendar.id, key, now().toISOString()] });
      await this.sync(orgId, calendar.id);
      return true;
    },

    /**
     * Marks an upcoming meeting as a sales call (it gets a booking, a report and a bot)
     * or not (it gets none of them, or only a bot with `bot`); null goes back to the guess.
     * Ruling out a meeting that reads like a sales call rules out later ones with the same
     * guests, until one is marked a sales call, unless `remember` is false. Then syncs the whole calendar, so all are settled.
     */
    async markSales(orgId: string, calendar: Calendar, eventId: string, sales: boolean | null, { bot = false, remember: may = true }: { bot?: boolean; remember?: boolean } = {}): Promise<boolean> {
      const events = await deps.recall.listCalendarEvents(calendar.id, { startsAfter: now().toISOString() });
      const ev = events.find((e) => e.id === eventId && !e.is_deleted);
      if (!ev) return false;
      const db = await deps.control.openOrgDb(orgId);
      const owner = calendar.email?.toLowerCase() ?? null;
      const rule = await ruleFor(orgId, owner);
      // A group call's guests are not remembered: a prospect can be in one.
      const remember = may && sales === false && !bot && guessOf(ev, owner, rule);
      if (sales !== false || remember) {
        for (const g of externalGuests(eventFacts(ev, owner), rule.internalDomains)) {
          if (remember) await db.execute({ sql: 'INSERT OR IGNORE INTO not_sales_guests (email, created_at) VALUES (?, ?)', args: [g.email, now().toISOString()] });
          else await db.execute({ sql: 'DELETE FROM not_sales_guests WHERE email = ?', args: [g.email] });
        }
      }
      if (sales === null) await db.execute({ sql: 'DELETE FROM calendar_marks WHERE calendar_id = ? AND event_id = ?', args: [calendar.id, eventId] });
      else
        await db.execute({
          sql: `INSERT INTO calendar_marks (calendar_id, event_id, sales, bot, created_at) VALUES (?, ?, ?, ?, ?)
                ON CONFLICT (calendar_id, event_id) DO UPDATE SET sales = excluded.sales, bot = excluded.bot`,
          args: [calendar.id, eventId, sales ? 1 : 0, bot ? 1 : 0, now().toISOString()],
        });
      await this.sync(orgId, calendar.id);
      return true;
    },

    /** Undoes a skip; the next sync gives the meeting its bot again. */
    async unskip(orgId: string, calendar: Calendar, eventId: string, scope: SkipScope): Promise<boolean> {
      const key = await skipKey(calendar, eventId, scope);
      if (!key) return false;
      const db = await deps.control.openOrgDb(orgId);
      await db.execute({ sql: 'DELETE FROM calendar_skips WHERE calendar_id = ? AND key = ?', args: [calendar.id, key] });
      await this.sync(orgId, calendar.id);
      return true;
    },

    /**
     * calendar.sync_events: schedules, moves or removes bots for the changed
     * events, or every event the first time after a start. One sync per calendar at a
     * time; one that arrives meanwhile runs after it.
     */
    sync(orgId: string, calendarId: string, updatedSince?: string): Promise<SyncResult> {
      const prev = syncing.get(calendarId) ?? Promise.resolve();
      const next = prev.catch(() => {}).then(async () => {
        const result = await runSync(orgId, calendarId, readInFull.has(calendarId) ? updatedSince : undefined);
        readInFull.add(calendarId);
        return result;
      });
      syncing.set(calendarId, next);
      return next.finally(() => {
        if (syncing.get(calendarId) === next) syncing.delete(calendarId);
      });
    },

    /** calendar.update: re-reads the calendar's status (connected or disconnected). */
    async updated(orgId: string, calendarId: string): Promise<RecallCalendar> {
      const calendar = await deps.recall.getCalendar(calendarId);
      const db = await deps.control.openOrgDb(orgId);
      const before = (await db.execute({ sql: 'SELECT status, user_id FROM calendars WHERE id = ?', args: [calendarId] })).rows[0];
      await db.execute({ sql: 'UPDATE calendars SET status = ?, email = ?, updated_at = ? WHERE id = ?', args: [calendar.status, calendar.platform_email, now().toISOString(), calendarId] });
      if (before && before.status !== 'disconnected' && calendar.status === 'disconnected') {
        await deps.notify?.(orgId, {
          userId: String(before.user_id),
          kind: 'calendar_disconnected',
          text: `Your calendar${calendar.platform_email ? ` (${calendar.platform_email})` : ''} disconnected, so new meetings get no notetaker. Connect it again.`,
          link: '/app/calendar',
        });
      }
      return calendar;
    },

    /** The org a Recall calendar belongs to, if Prepwon connected it. */
    async orgOf(calendarId: string): Promise<string | null> {
      const calendar = await deps.recall.getCalendar(calendarId);
      const orgId = calendar.metadata?.org;
      if (!orgId || !(await deps.control.getOrg(orgId))) return null;
      const db = await deps.control.openOrgDb(orgId);
      return (await db.execute({ sql: 'SELECT 1 FROM calendars WHERE id = ?', args: [calendarId] })).rows[0] ? orgId : null;
    },
  };
}

export type CalendarService = ReturnType<typeof calendarService>;
