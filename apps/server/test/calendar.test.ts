/** Reps' calendars: sign-in, Recall Calendar V2, the sync that schedules bots, and the routes. */
import type { ControlDb } from '@prepwon/db';
import { type RecallCalendar, type RecallCalendarEvent, signRecallWebhook } from '@prepwon/meetings';
import { describe, expect, it } from 'vitest';

import { bookingBot } from '../src/bookings/bot.ts';
import { bookingChanges } from '../src/bookings/changes.ts';
import { insertBooking } from '../src/bookings/insert.ts';
import { bookingRecordBy, type RecordBy } from '../src/bookings/record-by.ts';
import { bookingRemoval } from '../src/bookings/remove.ts';
import { calendarAuth, GOOGLE_SCOPES } from '../src/calendar/oauth.ts';
import { type CalendarRecall, calendarService } from '../src/calendar/service.ts';
import { appNotifier, noticeStore } from '../src/notices/store.ts';
import { usageMeter } from '../src/usage/caps.ts';
import { PUBLIC_URL, testServer, tick } from './helpers.ts';

const NOW = new Date('2026-12-16T12:00:00Z');
const WHSEC = `whsec_${Buffer.from('recall-test-secret-0123456789abcd').toString('base64')}`;
const REP = 'rep@acme-automation.test';

/** A Google Calendar event as Recall syncs it: an intro call with a roofer, two days out. */
function gEvent(over: Partial<RecallCalendarEvent> = {}, guests = ['owner@roofing.test']): RecallCalendarEvent {
  return {
    id: 'ev1',
    calendar_id: 'cal1',
    start_time: '2026-12-18T15:00:00Z',
    end_time: '2026-12-18T15:30:00Z',
    meeting_url: 'https://meet.google.com/abc-defg-hij',
    meeting_platform: 'google_meet',
    is_deleted: false,
    bots: [],
    raw: { summary: 'Intro call', status: 'confirmed', attendees: [{ email: REP, self: true, responseStatus: 'accepted' }, ...guests.map((email) => ({ email }))] },
    ...over,
  };
}

/** A Recall Calendar V2 API in memory, recording what Prepwon asks of it. */
function fakeRecall() {
  const calendars = new Map<string, RecallCalendar>();
  let events: RecallCalendarEvent[] = [];
  const log: string[] = [];
  const configs: Record<string, unknown>[] = [];
  const since: (string | undefined)[] = [];
  let n = 0;
  const recall: CalendarRecall = {
    async createCalendar(input) {
      const c: RecallCalendar = { id: `cal${++n}`, platform: input.platform, platform_email: REP, status: 'connected', metadata: input.metadata };
      calendars.set(c.id, c);
      log.push(`create ${c.id} ${input.oauthClientId} ${input.oauthRefreshToken}`);
      return c;
    },
    async updateCalendarToken(id, token) {
      log.push(`token ${id} ${token}`);
      return calendars.get(id)!;
    },
    async getCalendar(id) {
      const c = calendars.get(id);
      if (!c) throw new Error('404');
      return c;
    },
    async deleteCalendar(id) {
      log.push(`delete ${id}`);
      calendars.delete(id);
      return {};
    },
    async listCalendarEvents(_id, { updatedSince } = {}) {
      since.push(updatedSince);
      return events;
    },
    async scheduleCalendarEventBot(eventId, key, config) {
      log.push(`bot ${eventId} ${key}`);
      configs.push(config);
      const ev = events.find((e) => e.id === eventId)!;
      return { ...ev, bots: [{ bot_id: `bot-${eventId}`, start_time: ev.start_time, deduplication_key: key, meeting_url: ev.meeting_url! }] };
    },
    async deleteCalendarEventBot(eventId) {
      log.push(`unbot ${eventId}`);
      return { ...events.find((e) => e.id === eventId)!, bots: [] };
    },
  };
  return { recall, calendars, log, configs, since, setEvents: (e: RecallCalendarEvent[]) => (events = e) };
}

async function signIn(server: Awaited<ReturnType<typeof testServer>>, email: string) {
  const req = (path: string, body: unknown) =>
    new Request(`${PUBLIC_URL}${path}`, { method: 'POST', headers: { 'content-type': 'application/json', origin: PUBLIC_URL }, body: JSON.stringify(body) });
  await server.handlers.auth(req('/api/auth/email-otp/send-verification-otp', { email, type: 'sign-in' }));
  await tick();
  const code = server.sent.filter((s) => s.email === email).at(-1)!.code;
  const res = await server.handlers.auth(req('/api/auth/sign-in/email-otp', { email, otp: code }));
  const cookie = res.headers.get('set-cookie')!.split(';')[0]!;
  const session = (await (await server.handlers.auth(new Request(`${PUBLIC_URL}/api/auth/get-session`, { headers: { cookie } }))).json()) as { user: { id: string } };
  return { cookie, userId: session.user.id };
}

async function setup(options: { calendars?: boolean; website?: string; botMinutes?: number } = {}) {
  const fake = fakeRecall();
  const codes: string[] = [];
  const auth = {
    platforms: ['google_calendar' as const],
    authUrl: (_p: string, state: string) => new URL(`https://accounts.google.test/auth?state=${encodeURIComponent(state)}`),
    refreshToken: async (_p: string, code: string) => {
      codes.push(code);
      if (code === 'bad') throw new Error('invalid_grant');
      return `refresh-${code}`;
    },
    client: () => ({ id: 'google-client', secret: 'google-secret' }),
  };
  let clock = NOW;
  const server = await testServer({
    calendars: options.calendars === false ? undefined : (control: ControlDb) => calendarService({
            control,
            recall: fake.recall,
            auth,
            publicUrl: PUBLIC_URL,
            now: () => clock,
            notify: appNotifier(control),
            usage: options.botMinutes === undefined ? undefined : usageMeter({ control, defaults: { bot_minutes: options.botMinutes, research_runs: null, model_tokens: null, practice_minutes: null }, notify: appNotifier(control), now: () => clock }),
          }),
    recallWebhookSecret: WHSEC,
    appUrl: 'https://app.prepwon.test',
  });
  const org = await server.control.createOrg({ name: 'Acme Automation', website: options.website ?? 'https://www.acme-automation.test' });
  const owner = await signIn(server, 'owner@acme-automation.test');
  const rep = await signIn(server, REP);
  const stranger = await signIn(server, 'other@else.test');
  await server.control.addMember(org.id, owner.userId, 'owner');
  await server.control.addMember(org.id, rep.userId, 'member');

  const call = async (who: { cookie: string } | null, method: string, calendarId?: string, action?: 'connect' | 'events' | 'skip' | 'sales', body?: unknown, eventId?: string) => {
    const res = await server.handlers.calendars(
      new Request(`${PUBLIC_URL}/orgs/${org.id}/calendars`, {
        method,
        headers: { 'content-type': 'application/json', ...(who && { cookie: who.cookie }) },
        body: body === undefined ? undefined : JSON.stringify(body),
      }),
      org.id,
      calendarId,
      action,
      eventId,
    );
    const text = await res.text();
    return { status: res.status, body: text ? JSON.parse(text) : null };
  };
  /** Google's answer, followed as `who`'s browser would: the callback goes on to the web app, which finishes it with their session. */
  const finish = async (who: { cookie: string } | null, state: string, code: string) => {
    const back = await server.handlers.calendarCallback(new Request(`${PUBLIC_URL}/calendar/oauth/callback?state=${encodeURIComponent(state)}&code=${code}`));
    const to = new URL(back.headers.get('location')!);
    expect(to.origin + to.pathname).toBe('https://app.prepwon.test/app/calendar/finish');
    const res = await server.handlers.calendarFinish(
      new Request(`${PUBLIC_URL}/calendar/oauth/finish`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...(who && { cookie: who.cookie }) },
        body: JSON.stringify(Object.fromEntries(to.searchParams)),
      }),
    );
    return { status: res.status, connected: ((await res.json()) as { connected?: boolean }).connected };
  };
  /** Starts the rep's sign-in and answers it with `code`, as Google would. */
  const connect = async (who = rep, code = 'ok') => {
    const { body } = await call(who, 'POST', undefined, 'connect', { platform: 'google_calendar' });
    const state = new URL(body.url).searchParams.get('state')!;
    return { state, ...(await finish(who, state, code)) };
  };
  const webhook = async (event: unknown, secret = WHSEC) => {
    const payload = JSON.stringify(event);
    const id = `msg_${Math.random()}`;
    const ts = Math.floor(Date.now() / 1000);
    const res = await server.handlers.recallWebhook(
      new Request(`${PUBLIC_URL}/recall/calendar`, {
        method: 'POST',
        headers: { 'webhook-id': id, 'webhook-timestamp': String(ts), 'webhook-signature': signRecallWebhook(secret, id, ts, payload) },
        body: payload,
      }),
    );
    for (let i = 0; i < 20; i++) await tick();
    return res.status;
  };
  const db = await server.control.openOrgDb(org.id);
  const bots = async () => (await db.execute('SELECT event_id, status, bot_id, starts_at, ends_at, hook_secret, note FROM calendar_bots ORDER BY created_at')).rows;
  return { server, org, owner, rep, stranger, call, connect, finish, webhook, fake, codes, db, bots, advance: (ms: number) => (clock = new Date(clock.getTime() + ms)) };
}

describe('calendar sign-in', () => {
  it('asks Google for offline, read-only access with PKCE on our callback', () => {
    const url = calendarAuth({ google: { id: 'gid', secret: 'gs' } }, 'https://api.prepwon.test').authUrl('google_calendar', 'o1.state', 'v'.repeat(43));
    expect(url.origin + url.pathname).toBe('https://accounts.google.com/o/oauth2/v2/auth');
    expect(Object.fromEntries(url.searchParams)).toMatchObject({
      client_id: 'gid',
      redirect_uri: 'https://api.prepwon.test/calendar/oauth/callback',
      state: 'o1.state',
      scope: GOOGLE_SCOPES.join(' '),
      code_challenge_method: 'S256',
      access_type: 'offline',
      prompt: 'consent',
    });
    expect(calendarAuth({}, 'https://x.test').platforms).toEqual([]);
  });

  it("connects the rep's calendar in Recall once, and lists it only to them and owners", async () => {
    const t = await setup();
    expect((await t.call(null, 'GET')).status).toBe(401);
    expect((await t.call(t.stranger, 'GET')).status).toBe(404);
    expect((await t.call(t.rep, 'POST', undefined, 'connect', { platform: 'microsoft_outlook' })).status).toBe(400);

    const first = await t.connect();
    expect(first).toMatchObject({ status: 200, connected: true });
    expect(t.fake.log).toEqual(['create cal1 google-client refresh-ok']);
    expect(t.fake.calendars.get('cal1')!.metadata).toEqual({ org: t.org.id, user: t.rep.userId });

    // The state works once.
    expect((await t.finish(t.rep, first.state, 'ok')).connected).toBe(false);

    // Signing in again keeps one calendar and gives it the new token.
    await t.connect(t.rep, 'again');
    expect(t.fake.log.slice(1)).toEqual(['create cal2 google-client refresh-again', 'delete cal2', 'token cal1 refresh-again']);

    const mine = await t.call(t.rep, 'GET');
    expect(mine.body).toEqual({ platforms: ['google_calendar'], calendars: [{ id: 'cal1', userId: t.rep.userId, platform: 'google_calendar', email: REP, status: 'connected', mine: true }] });
    expect((await t.call(t.owner, 'GET')).body.calendars).toHaveLength(1);
  });

  it('refuses an old state or a failed code exchange', async () => {
    const t = await setup();
    const { body } = await t.call(t.rep, 'POST', undefined, 'connect', { platform: 'google_calendar' });
    const state = new URL(body.url).searchParams.get('state')!;
    t.advance(11 * 60_000);
    expect((await t.finish(t.rep, state, 'ok')).connected).toBe(false);
    expect((await t.connect(t.rep, 'bad')).connected).toBe(false);
    expect(t.fake.log).toEqual([]);
    expect((await (await setup({ calendars: false })).call(null, 'GET')).status).toBe(401);
  });
});

describe('a calendar sign-in link opened by someone else', () => {
  it('connects nothing for another person or a signed-out visitor, and still works for the rep', async () => {
    const t = await setup();
    const { body } = await t.call(t.rep, 'POST', undefined, 'connect', { platform: 'google_calendar' });
    const state = new URL(body.url).searchParams.get('state')!;

    expect(await t.finish(t.stranger, state, 'theirs')).toEqual({ status: 200, connected: false });
    // A teammate, even an owner, is someone else too.
    expect((await t.finish(t.owner, state, 'theirs')).connected).toBe(false);
    expect((await t.finish(null, state, 'theirs')).status).toBe(401);
    expect(t.codes).toEqual([]);
    expect(t.fake.log).toEqual([]);

    expect((await t.finish(t.rep, state, 'ok')).connected).toBe(true);
  });

  it('goes back to the calendar page when the provider sends no code', async () => {
    const t = await setup();
    const back = await t.server.handlers.calendarCallback(new Request(`${PUBLIC_URL}/calendar/oauth/callback?error=access_denied`));
    expect(back.headers.get('location')).toBe('https://app.prepwon.test/app/calendar?calendar=failed');
  });
});

describe('calendar sync', () => {
  it('reads a company website saved without https and counts its domain as internal', async () => {
    const t = await setup({ website: 'acme.test' });
    await t.connect();
    const team = gEvent({ id: 'ev3', start_time: '2026-12-19T15:00:00Z', end_time: '2026-12-19T16:00:00Z', meeting_url: 'https://meet.google.com/kim-team-sync' }, ['kim@acme.test']);
    t.fake.setEvents([gEvent(), team]);

    const events = await t.call(t.rep, 'GET', 'cal1', 'events');
    expect(events.status).toBe(200);
    expect(events.body.events.map((e: { id: string; decision: unknown }) => [e.id, e.decision])).toEqual([
      ['ev1', { record: true }],
      ['ev3', { record: false, reason: 'internal_only' }],
    ]);
    expect(await t.webhook({ event: 'calendar.sync_events', data: { calendar_id: 'cal1', last_updated_ts: '2026-12-16T11:00:00Z' } })).toBe(202);
  });

  it('lists upcoming events and gives a booked external call a bot through the signed webhook', async () => {
    const t = await setup();
    await t.connect();
    const internal = gEvent({ id: 'ev2', start_time: '2026-12-19T15:00:00Z', end_time: '2026-12-19T16:00:00Z', meeting_url: 'https://meet.google.com/xyz-team-sync' }, ['sam@acme-automation.test']);
    t.fake.setEvents([gEvent(), internal]);

    const events = await t.call(t.rep, 'GET', 'cal1', 'events');
    expect(events.body.events.map((e: { id: string; decision: unknown; bot: unknown }) => [e.id, e.decision, e.bot])).toEqual([
      ['ev1', { record: true }, null],
      ['ev2', { record: false, reason: 'internal_only' }, null],
    ]);
    expect((await t.call(t.owner, 'GET', 'cal1', 'events')).status).toBe(200);

    expect(await t.webhook({ event: 'calendar.sync_events', data: { calendar_id: 'cal1', last_updated_ts: '2026-12-16T11:00:00Z' } }, `whsec_${Buffer.from('wrong-secret-0123456789abcdefgh').toString('base64')}`)).toBe(401);
    expect(await t.webhook({ event: 'calendar.sync_events', data: { calendar_id: 'cal1', last_updated_ts: '2026-12-16T11:00:00Z' } })).toBe(202);

    expect(t.fake.log.at(-1)).toBe('bot ev1 2026-12-18T15:00:00Z-https://meet.google.com/abc-defg-hij');
    const rows = await t.bots();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ event_id: 'ev1', status: 'scheduled', bot_id: 'bot-ev1' });
    expect(String(rows[0]!.hook_secret)).toMatch(/^[0-9a-f]{64}$/);
    const config = t.fake.configs[0]!;
    expect(config.bot_name).toBe('Acme Automation Notetaker');
    expect(config).not.toHaveProperty('meeting_url');
    expect(config).not.toHaveProperty('join_at');
    expect((await t.call(t.rep, 'GET', 'cal1', 'events')).body.events[0].bot).toBe('scheduled');

    // The same sync again books nothing new; a declined meeting loses its bot.
    await t.webhook({ event: 'calendar.sync_events', data: { calendar_id: 'cal1' } });
    expect(t.fake.log.filter((l) => l.startsWith('bot '))).toHaveLength(1);
    t.fake.setEvents([gEvent({ raw: { summary: 'Intro call', attendees: [{ email: REP, self: true, responseStatus: 'declined' }, { email: 'owner@roofing.test' }] } })]);
    await t.webhook({ event: 'calendar.sync_events', data: { calendar_id: 'cal1' } });
    expect(t.fake.log.at(-1)).toBe('unbot ev1');
    expect((await t.bots())[0]).toMatchObject({ status: 'removed' });
  });

  it('sends no new bot past the monthly notetaker minutes, and says why on the meeting', async () => {
    const t = await setup({ botMinutes: 0 });
    await t.connect();
    t.fake.setEvents([gEvent()]);
    await t.webhook({ event: 'calendar.sync_events', data: { calendar_id: 'cal1' } });
    expect(t.fake.log.filter((l) => l.startsWith('bot '))).toEqual([]);
    expect((await t.bots())[0]).toMatchObject({ event_id: 'ev1', status: 'failed', note: expect.stringContaining('notetaker minutes for this month') });
  });

  it('moves a rescheduled bot and leaves a booked meeting to its booking bot', async () => {
    const t = await setup();
    await t.connect();
    const svc = calendarService({ control: t.server.control, recall: t.fake.recall, auth: { platforms: [], authUrl: () => new URL('https://x'), refreshToken: async () => '', client: () => ({ id: '', secret: '' }) }, publicUrl: PUBLIC_URL, now: () => NOW });

    t.fake.setEvents([gEvent()]);
    expect((await svc.sync(t.org.id, 'cal1')).scheduled).toBe(1);
    t.fake.setEvents([gEvent({ start_time: '2026-12-18T16:00:00Z', end_time: '2026-12-18T16:30:00Z' })]);
    expect((await svc.sync(t.org.id, 'cal1')).scheduled).toBe(1);
    expect((await t.bots())[0]).toMatchObject({ status: 'scheduled', starts_at: '2026-12-18T16:00:00Z', ends_at: '2026-12-18T16:30:00Z' });
    // A meeting made longer keeps its bot and its new end.
    t.fake.setEvents([gEvent({ start_time: '2026-12-18T16:00:00Z', end_time: '2026-12-18T17:00:00Z' })]);
    expect((await svc.sync(t.org.id, 'cal1')).scheduled).toBe(0);
    expect((await t.bots())[0]).toMatchObject({ ends_at: '2026-12-18T17:00:00Z' });

    // A meeting whose booking already has a bot gets no second one.
    const bookingId = (await insertBooking(
      t.db,
      { prospectEmail: 'ana@plumbing.test', prospectName: 'Ana', website: 'https://plumbing.test', meetingUrl: 'https://meet.google.com/ppp-qqqq-rrr', startAt: '2026-12-20T15:00:00Z' },
      'calendar:other-rep',
    ))!;
    await t.db.execute({ sql: "INSERT INTO calls (id, booking_id, status, bot_id, created_at) VALUES ('c1', ?, 'scheduled', 'booking-bot', 'x')", args: [bookingId] });
    t.fake.setEvents([gEvent({ id: 'ev3', start_time: '2026-12-20T15:00:00Z', end_time: '2026-12-20T15:30:00Z', meeting_url: 'https://meet.google.com/ppp-qqqq-rrr' }, ['ana@plumbing.test'])]);
    expect(await svc.sync(t.org.id, 'cal1')).toMatchObject({ scheduled: 0, booked: 1 });
  });

  it('skips one meeting or a whole series, removes their bots and calendar-made bookings, and undoes it', async () => {
    const t = await setup();
    await t.connect();
    const weekly = (id: string, day: number) =>
      gEvent({
        id,
        start_time: `2026-12-${day}T21:00:00Z`,
        end_time: `2026-12-${day}T22:00:00Z`,
        meeting_url: `https://zoom.us/j/12345${day}`,
        raw: { summary: 'Coaching', status: 'confirmed', recurringEventId: 'coach', attendees: [{ email: REP, self: true, responseStatus: 'accepted' }, { email: 'coach@coaching.test' }] },
      });
    t.fake.setEvents([gEvent(), weekly('w1', 23), weekly('w2', 30)]);
    await t.webhook({ event: 'calendar.sync_events', data: { calendar_id: 'cal1' } });
    // A recurring meeting is not a sales call: no bot, until the rep asks for one.
    expect((await t.bots()).map((b) => b.event_id)).toEqual(['ev1']);
    for (const id of ['w1', 'w2']) expect((await t.call(t.rep, 'POST', 'cal1', 'sales', { sales: false, bot: true }, id)).status).toBe(200);
    expect((await t.bots()).map((b) => [b.event_id, b.status])).toEqual([['ev1', 'scheduled'], ['w1', 'scheduled'], ['w2', 'scheduled']]);
    const bookings = async () => (await t.db.execute('SELECT prospect_email, cancelled_at, hidden FROM bookings ORDER BY starts_at')).rows;
    expect((await bookings()).map((b) => b.prospect_email)).toEqual(['owner@roofing.test']);

    // A stranger can't, an unknown event is 404, and a one-off meeting has no series to skip.
    expect((await t.call(t.stranger, 'POST', 'cal1', 'skip', { scope: 'event' }, 'w1')).status).toBe(404);
    expect((await t.call(t.rep, 'POST', 'cal1', 'skip', { scope: 'event' }, 'nope')).status).toBe(404);
    expect((await t.call(t.rep, 'POST', 'cal1', 'skip', { scope: 'series' }, 'ev1')).status).toBe(404);
    expect((await t.call(t.rep, 'POST', 'cal1', 'skip', { scope: 'all' }, 'w1')).status).toBe(400);

    expect((await t.call(t.rep, 'POST', 'cal1', 'skip', { scope: 'series' }, 'w1')).status).toBe(200);
    expect(t.fake.log.slice(-2)).toEqual(['unbot w1', 'unbot w2']);
    expect((await t.bots()).map((b) => [b.event_id, b.status])).toEqual([['ev1', 'scheduled'], ['w1', 'removed'], ['w2', 'removed']]);
    expect((await bookings()).map((b) => [b.prospect_email, b.cancelled_at === null])).toEqual([['owner@roofing.test', true]]);

    // They show as skipped, and a sync brings no bot back.
    await t.webhook({ event: 'calendar.sync_events', data: { calendar_id: 'cal1' } });
    expect(t.fake.log.filter((l) => l.startsWith('bot w'))).toHaveLength(2);
    const listed = (await t.call(t.rep, 'GET', 'cal1', 'events')).body.events.map((e: { id: string; decision: unknown; skipped: unknown; seriesId: unknown }) => [e.id, e.decision, e.skipped, e.seriesId]);
    expect(listed).toEqual([
      ['ev1', { record: true }, null, null],
      ['w1', { record: false, reason: 'skipped' }, 'series', 'coach'],
      ['w2', { record: false, reason: 'skipped' }, 'series', 'coach'],
    ]);

    // One meeting on its own, then undo both.
    expect((await t.call(t.rep, 'POST', 'cal1', 'skip', { scope: 'event' }, 'ev1')).status).toBe(200);
    expect(t.fake.log.at(-1)).toBe('unbot ev1');
    expect((await bookings()).map((b) => [b.cancelled_at === null, b.hidden])).toEqual([[false, 'skipped']]);
    expect((await t.call(t.rep, 'DELETE', 'cal1', 'skip', { scope: 'series' }, 'w2')).status).toBe(200);
    expect(t.fake.log.filter((l) => l.startsWith('bot w')).slice(-2)).toEqual(['bot w1 2026-12-23T21:00:00Z-https://zoom.us/j/1234523', 'bot w2 2026-12-30T21:00:00Z-https://zoom.us/j/1234530']);
    expect((await t.call(t.rep, 'DELETE', 'cal1', 'skip', { scope: 'event' }, 'ev1')).status).toBe(200);
    expect((await t.bots()).every((b) => b.status === 'scheduled')).toBe(true);
  });

  it('gives a group meeting no bot and no report, and lets the rep mark it either way', async () => {
    const t = await setup();
    await t.connect();
    const panel = ['jmoore@repupgrade.test', 'a@one.test', 'b@two.test', 'c@three.test', 'd@four.test', 'e@five.test', 'f@six.test'];
    const group = gEvent({ id: 'g1', start_time: '2026-12-21T17:15:00Z', end_time: '2026-12-21T17:45:00Z', meeting_url: 'https://zoom.us/j/777' }, panel);
    const twoCompanies = gEvent({ id: 'g2', start_time: '2026-12-22T17:00:00Z', end_time: '2026-12-22T17:30:00Z', meeting_url: 'https://zoom.us/j/778' }, ['a@acme.test', 'b@other.test']);
    t.fake.setEvents([gEvent(), group, twoCompanies]);
    await t.webhook({ event: 'calendar.sync_events', data: { calendar_id: 'cal1' } });
    const bookings = async () => (await t.db.execute('SELECT prospect_email, cancelled_at, hidden FROM bookings ORDER BY starts_at')).rows.map((b) => [b.prospect_email, b.cancelled_at === null, b.hidden]);
    const bots = async () => (await t.bots()).map((b) => [b.event_id, b.status]);
    expect(await bots()).toEqual([['ev1', 'scheduled']]);
    expect(await bookings()).toEqual([['owner@roofing.test', true, null]]);
    const listed = async () => (await t.call(t.rep, 'GET', 'cal1', 'events')).body.events.map((e: { id: string; salesCall: boolean; salesMark: boolean | null }) => [e.id, e.salesCall, e.salesMark]);
    expect(await listed()).toEqual([['ev1', true, null], ['g1', false, null], ['g2', false, null]]);

    // Bad input and strangers are refused.
    expect((await t.call(t.rep, 'POST', 'cal1', 'sales', { sales: 'yes' }, 'g1')).status).toBe(400);
    expect((await t.call(t.rep, 'POST', 'cal1', 'sales', { sales: true }, 'nope')).status).toBe(404);
    expect((await t.call(t.stranger, 'POST', 'cal1', 'sales', { sales: true }, 'g1')).status).toBe(404);

    // Marked a sales call: a booking for its first outside guest. Marked not: the guessed one goes, with its bot,
    // and leaves the lists, since its meeting was not cancelled.
    expect((await t.call(t.rep, 'POST', 'cal1', 'sales', { sales: true }, 'g2')).status).toBe(200);
    expect((await t.call(t.rep, 'POST', 'cal1', 'sales', { sales: false }, 'ev1')).status).toBe(200);
    expect(await bookings()).toEqual([['owner@roofing.test', false, 'not_sales'], ['a@acme.test', true, null]]);
    expect(await bots()).toEqual([['ev1', 'removed'], ['g2', 'scheduled']]);
    expect(await listed()).toEqual([['ev1', false, false], ['g1', false, null], ['g2', true, true]]);

    // Back to the guess: ev1's booking returns, g2's goes.
    expect((await t.call(t.rep, 'POST', 'cal1', 'sales', { sales: null }, 'ev1')).status).toBe(200);
    expect((await t.call(t.rep, 'POST', 'cal1', 'sales', { sales: null }, 'g2')).status).toBe(200);
    expect(await bookings()).toEqual([['owner@roofing.test', true, null], ['a@acme.test', false, 'not_sales']]);
    expect(await bots()).toEqual([['ev1', 'scheduled'], ['g2', 'removed']]);

    // A bot alone, when the rep asks for one.
    expect((await t.call(t.rep, 'POST', 'cal1', 'sales', { sales: false, bot: true }, 'g1')).status).toBe(200);
    expect((await bots()).at(-1)).toEqual(['g1', 'scheduled']);
    expect(await bookings()).toHaveLength(2);
  });

  it('remembers a guest the rep ruled out, until a meeting with them is marked a sales call', async () => {
    const t = await setup();
    await t.connect();
    const later = gEvent({ id: 'ev2', start_time: '2026-12-22T15:00:00Z', end_time: '2026-12-22T15:30:00Z', meeting_url: 'https://zoom.us/j/222' });
    const other = gEvent({ id: 'ev3', start_time: '2026-12-23T15:00:00Z', end_time: '2026-12-23T15:30:00Z', meeting_url: 'https://zoom.us/j/333' }, ['ana@plumbing.test']);
    const group = gEvent({ id: 'g1', start_time: '2026-12-21T15:00:00Z', end_time: '2026-12-21T15:30:00Z', meeting_url: 'https://zoom.us/j/444' }, ['ana@plumbing.test', 'b@two.test']);
    const sync = () => t.webhook({ event: 'calendar.sync_events', data: { calendar_id: 'cal1' } });
    const sales = async () => (await t.call(t.rep, 'GET', 'cal1', 'events')).body.events.filter((e: { salesCall: boolean }) => e.salesCall).map((e: { id: string }) => e.id);
    t.fake.setEvents([gEvent(), group, other]);
    await sync();
    // Ruling out a group call says nothing about a guest in it.
    await t.call(t.rep, 'POST', 'cal1', 'sales', { sales: false }, 'g1');
    await t.call(t.rep, 'POST', 'cal1', 'sales', { sales: false }, 'ev1');
    expect(await sales()).toEqual(['ev3']);

    t.fake.setEvents([gEvent(), group, other, later]);
    await sync();
    expect(await sales()).toEqual(['ev3']);
    expect((await t.bots()).map((b) => b.event_id)).toEqual(['ev1', 'ev3']);

    await t.call(t.rep, 'POST', 'cal1', 'sales', { sales: true }, 'ev2');
    expect((await t.bots()).at(-1)).toMatchObject({ event_id: 'ev2', status: 'scheduled' });
    expect((await t.db.execute('SELECT email FROM not_sales_guests')).rows).toEqual([]);
  });

  it('keeps a call that shares another booking a sales call when guests from two companies join, and hides it when the rep says no', async () => {
    const t = await setup();
    await t.connect();
    t.fake.setEvents([gEvent()]);
    const sync = () => t.webhook({ event: 'calendar.sync_events', data: { calendar_id: 'cal1' } });
    await sync();
    // Another rep's calendar made the booking first; then a guest from another company joins.
    await t.db.execute("UPDATE bookings SET booking_key = 'calendar:other-rep'");
    t.fake.setEvents([gEvent({}, ['owner@roofing.test', 'partner@other.test'])]);
    await sync();
    const booking = async () => (await t.db.execute('SELECT cancelled_at, hidden FROM bookings')).rows.map((b) => [b.cancelled_at === null, b.hidden]);
    expect(await booking()).toEqual([[true, null]]);
    expect((await t.bots())[0]!.status).toBe('scheduled');
    await t.call(t.rep, 'POST', 'cal1', 'sales', { sales: false }, 'ev1');
    expect(await booking()).toEqual([[false, 'not_sales']]);
    await t.call(t.rep, 'POST', 'cal1', 'sales', { sales: null }, 'ev1');
    expect(await booking()).toEqual([[true, null]]);
  });

  it('settles bookings and bots from before the rule: off the lists, not shown as cancelled', async () => {
    const t = await setup();
    await t.connect();
    t.fake.setEvents([gEvent()]);
    const changed = { event: 'calendar.sync_events', data: { calendar_id: 'cal1', last_updated_ts: '2026-12-16T11:00:00Z' } };
    await t.webhook(changed);
    await t.webhook(changed);
    // The first change after a start reads every meeting, the next only what changed.
    expect(t.fake.since).toEqual([undefined, '2026-12-16T11:00:00Z']);
    // Before: ruled out by being cancelled, with its bot still going.
    await t.db.execute("UPDATE bookings SET cancelled_at = '2026-12-16T00:00:00.000Z'");
    t.fake.setEvents([gEvent({}, ['a@one.test', 'b@two.test', 'c@three.test', 'd@four.test'])]);
    await t.webhook({ event: 'calendar.sync_events', data: { calendar_id: 'cal1' } });
    expect((await t.db.execute('SELECT hidden FROM bookings')).rows[0]!.hidden).toBe('not_sales');
    expect((await t.bots())[0]!.status).toBe('removed');
  });

  it('makes a booking with a report from a hand-sent invite, and follows its moves and cancel', async () => {
    const t = await setup();
    await t.connect();
    const created: string[] = [];
    const changes: [string, string][] = [];
    const svc = calendarService({
      control: t.server.control,
      recall: t.fake.recall,
      auth: { platforms: [], authUrl: () => new URL('https://x'), refreshToken: async () => '', client: () => ({ id: '', secret: '' }) },
      publicUrl: PUBLIC_URL,
      bookings: { created: (_o, id) => void created.push(id), changed: (_o, id, c) => void changes.push([id, c]) },
      now: () => NOW,
    });

    t.fake.setEvents([gEvent()]);
    expect(await svc.sync(t.org.id, 'cal1')).toMatchObject({ scheduled: 1, created: 1 });
    const booking = async () => (await t.db.execute('SELECT id, prospect_email, prospect_website, starts_at, cancelled_at, payload FROM bookings')).rows;
    const [b] = await booking();
    expect(b).toMatchObject({ prospect_email: 'owner@roofing.test', prospect_website: 'https://roofing.test', starts_at: '2026-12-18T15:00:00.000Z', cancelled_at: null });
    expect(JSON.parse(String(b!.payload))).toMatchObject({ prospectName: 'owner', website: 'https://roofing.test' });
    expect(created).toEqual([b!.id]);
    expect((await t.db.execute('SELECT booking_id FROM calendar_bots')).rows[0]!.booking_id).toBe(b!.id);

    // The same sync again makes nothing new.
    expect((await svc.sync(t.org.id, 'cal1')).created).toBe(0);

    t.fake.setEvents([gEvent({ start_time: '2026-12-18T17:00:00Z', end_time: '2026-12-18T17:30:00Z' })]);
    await svc.sync(t.org.id, 'cal1');
    expect((await booking())[0]).toMatchObject({ starts_at: '2026-12-18T17:00:00.000Z' });

    t.fake.setEvents([gEvent({ start_time: '2026-12-18T17:00:00Z', end_time: '2026-12-18T17:30:00Z', is_deleted: true })]);
    await svc.sync(t.org.id, 'cal1');
    expect((await booking())[0]!.cancelled_at).not.toBeNull();
    expect((await booking())).toHaveLength(1);
    expect(changes).toEqual([
      [b!.id, 'moved'],
      [b!.id, 'cancelled'],
    ]);
  });

  it('gives a guest with a personal email a booking with no website', async () => {
    const t = await setup();
    await t.connect();
    const svc = calendarService({ control: t.server.control, recall: t.fake.recall, auth: { platforms: [], authUrl: () => new URL('https://x'), refreshToken: async () => '', client: () => ({ id: '', secret: '' }) }, publicUrl: PUBLIC_URL, now: () => NOW });
    t.fake.setEvents([gEvent({}, ['dana.roofs@gmail.com'])]);
    await svc.sync(t.org.id, 'cal1');
    expect((await t.db.execute('SELECT prospect_website FROM bookings')).rows).toEqual([expect.objectContaining({ prospect_website: null })]);
  });

  it('joins a meeting to the booking another calendar made: one booking, one report', async () => {
    const t = await setup();
    await t.connect();
    const created: string[] = [];
    const svc = calendarService({
      control: t.server.control,
      recall: t.fake.recall,
      auth: { platforms: [], authUrl: () => new URL('https://x'), refreshToken: async () => '', client: () => ({ id: '', secret: '' }) },
      publicUrl: PUBLIC_URL,
      bookings: { created: (_o, id) => void created.push(id), changed: () => {} },
      now: () => NOW,
    });
    const id = await insertBooking(
      t.db,
      { prospectEmail: 'owner@roofing.test', prospectName: 'Dana Ortiz', website: 'https://ridgeroofing.test', meetingUrl: 'https://meet.google.com/abc-defg-hij', startAt: '2026-12-18T15:00:00Z' },
      'calendar:other-rep',
    );
    t.fake.setEvents([gEvent()]);
    expect(await svc.sync(t.org.id, 'cal1')).toMatchObject({ created: 0 });
    expect((await t.db.execute('SELECT booking_id FROM calendar_bots')).rows[0]!.booking_id).toBe(id);
    expect((await t.db.execute('SELECT id FROM bookings')).rows).toHaveLength(1);
    expect(created).toEqual([]);
  });

  it('records a disconnect, ignores calendars it did not connect, and removes a calendar', async () => {
    const t = await setup();
    await t.connect();
    t.fake.calendars.set('cal1', { ...t.fake.calendars.get('cal1')!, status: 'disconnected' });
    await t.webhook({ event: 'calendar.update', data: { calendar_id: 'cal1' } });
    expect((await t.call(t.rep, 'GET')).body.calendars[0].status).toBe('disconnected');
    // The rep who connected it is told once, with a link to connect it again.
    const notices = async (who: { userId: string }) => (await noticeStore(t.server.control).list(t.org.id, who.userId)).map((n) => [n.kind, n.text, n.link]);
    const told = [['calendar_disconnected', `Your calendar (${t.fake.calendars.get('cal1')!.platform_email}) disconnected, so new meetings get no notetaker. Connect it again.`, '/app/calendar']];
    expect(await notices(t.rep)).toEqual(told);
    await t.webhook({ event: 'calendar.update', data: { calendar_id: 'cal1' } });
    expect(await notices(t.rep)).toEqual(told);
    expect(await notices(t.owner)).toEqual([]);

    t.fake.calendars.set('other', { id: 'other', platform: 'google_calendar', platform_email: 'x@y.test', status: 'connected', metadata: {} });
    expect(await t.webhook({ event: 'calendar.sync_events', data: { calendar_id: 'other' } })).toBe(202);
    expect(t.fake.log.filter((l) => l.startsWith('bot '))).toEqual([]);

    expect((await t.call(t.stranger, 'DELETE', 'cal1')).status).toBe(404);
    expect((await t.call(t.rep, 'DELETE', 'cal1')).status).toBe(204);
    expect(t.fake.log.at(-1)).toBe('delete cal1');
    expect((await t.call(t.rep, 'GET')).body.calendars).toEqual([]);
  });
});

/** What a rep's booked calls become. */
describe('bookings from the calendar alone', () => {
  /** An invite as FluentBooking and Cal.com write it, with the form's answers in the description. */
  const invite = (answers = '', email = 'dana.roofs@gmail.com') =>
    `What: \nFree call between Rae Agent and Dana Ortiz\n\nWho: \nRae Agent - Organizer\n${REP}\n\nDana Ortiz\n${email}\n\nWhere: \nGoogle Meet\n\n${answers}`;
  const booked = (over: Partial<RecallCalendarEvent>, email: string, raw: Record<string, unknown> = {}): RecallCalendarEvent =>
    gEvent({
      ...over,
      raw: { summary: 'Free call', status: 'confirmed', description: invite('', email), attendees: [{ email: REP, self: true, responseStatus: 'accepted' }, { email, responseStatus: 'accepted' }], ...raw },
    });
  const PHONE = { meeting_url: null, meeting_platform: null };

  async function calendarOnly() {
    const t = await setup();
    await t.connect();
    const created: string[] = [];
    const changes: [string, string][] = [];
    const pending: Promise<void>[] = [];
    const onChange = bookingChanges({ control: t.server.control, recall: null, publicUrl: PUBLIC_URL, now: () => NOW });
    const svc = calendarService({
      control: t.server.control,
      recall: t.fake.recall,
      auth: { platforms: [], authUrl: () => new URL('https://x'), refreshToken: async () => '', client: () => ({ id: '', secret: '' }) },
      publicUrl: PUBLIC_URL,
      bookings: {
        created: (_o, id) => void created.push(id),
        changed: (o, id, c) => {
          changes.push([id, c]);
          pending.push(onChange(o, id, c));
        },
      },
      now: () => NOW,
    });
    const sync = async (...events: RecallCalendarEvent[]) => {
      t.fake.setEvents(events);
      const result = await svc.sync(t.org.id, 'cal1');
      await Promise.all(pending.splice(0));
      return result;
    };
    const bookings = async () =>
      (await t.db.execute('SELECT id, payload, prospect_email, prospect_website, meeting_url, starts_at, cancelled_at FROM bookings ORDER BY starts_at')).rows.map((r) => ({
        id: String(r.id),
        name: (JSON.parse(String(r.payload)) as { prospectName: string }).prospectName,
        email: r.prospect_email,
        website: r.prospect_website,
        link: r.meeting_url,
        at: r.starts_at,
        on: r.cancelled_at === null,
      }));
    return { ...t, svc, sync, created, changes, bookings };
  }

  it('books a work-email guest under their company website', async () => {
    const t = await calendarOnly();
    expect(await t.sync(booked({}, 'dana@roofing.test'))).toMatchObject({ scheduled: 1, created: 1 });
    expect(await t.bookings()).toEqual([expect.objectContaining({ name: 'Dana Ortiz', email: 'dana@roofing.test', website: 'https://roofing.test', on: true })]);
    expect(t.created).toHaveLength(1);
  });

  it('finds a Gmail guest\'s website in the invite', async () => {
    const t = await calendarOnly();
    await t.sync(booked({}, 'dana.roofs@gmail.com', { description: invite('Company: \nRidge Roofing\n\nCompany website: \nwww.ridgeroofing.test') }));
    expect(await t.bookings()).toEqual([expect.objectContaining({ name: 'Dana Ortiz', website: 'https://www.ridgeroofing.test' })]);
  });

  it('keeps what the prospect wrote on the form, and follows a change to it', async () => {
    const t = await calendarOnly();
    const wrote = async () => (await t.db.execute('SELECT form_answers FROM bookings ORDER BY starts_at')).rows.map((r) => JSON.parse(String(r.form_answers)) as unknown);
    const saying = (text: string, over: Partial<RecallCalendarEvent> = {}) => booked(over, 'dana@roofing.test', { description: invite(text, 'dana@roofing.test'), location: 'https://meet.google.com/abc-defg-hij' });
    await t.sync(saying('What do you need help with?: \nWe miss calls.'));
    expect(await wrote()).toEqual([[{ question: 'What do you need help with?', answer: 'We miss calls.' }]]);

    await t.sync(saying('What do you need help with?: \nQuotes take a week.'));
    expect(await wrote()).toEqual([[{ question: 'What do you need help with?', answer: 'Quotes take a week.' }]]);
    // Another rep's copy of the call, or a hand-made one, never replaces them.
    await t.db.execute("UPDATE bookings SET booking_key = 'calendar:theirs'");
    await t.sync(saying(''));
    await t.sync(saying('Your role: \nOwner'));
    expect(await wrote()).toEqual([[{ question: 'What do you need help with?', answer: 'Quotes take a week.' }]]);
    await t.db.execute("UPDATE bookings SET booking_key = 'calendar:ev1'");
    await t.sync(saying(''));
    expect(await wrote()).toEqual([null]);
    // A call booked before answers were kept gets them on the next sync, a phone call too.
    await t.sync(saying('Your role: \nOwner', PHONE));
    expect(await wrote()).toEqual([[{ question: 'Your role', answer: 'Owner' }]]);
    expect(t.created).toHaveLength(1);
  });

  it('books a Gmail guest with no website in the invite, and never takes our own or a tool\'s link for one', async () => {
    const t = await calendarOnly();
    await t.sync(booked({}, 'dana.roofs@gmail.com', { description: invite('Change it: https://book.acme-automation.test/?meeting=1\nhttps://calendly.com/reschedulings/1') }));
    expect(await t.bookings()).toEqual([expect.objectContaining({ name: 'Dana Ortiz', website: null, on: true })]);
    expect(t.created).toHaveLength(1);
  });

  it('books a phone call: a booking and report with no bot, tied to the rep, once', async () => {
    const t = await calendarOnly();
    expect(await t.sync(booked(PHONE, 'dana@roofing.test'))).toMatchObject({ scheduled: 0, created: 1 });
    const [b] = await t.bookings();
    expect(b).toMatchObject({ website: 'https://roofing.test', link: '', at: '2026-12-18T15:00:00.000Z' });
    expect(t.created).toEqual([b!.id]);
    expect(t.fake.log.filter((l) => l.startsWith('bot '))).toEqual([]);
    expect((await t.db.execute('SELECT calendar_id, status, booking_id FROM calendar_bots')).rows).toEqual([expect.objectContaining({ calendar_id: 'cal1', status: 'removed', booking_id: b!.id })]);
    expect((await t.sync(booked(PHONE, 'dana@roofing.test'))).created).toBe(0);
    expect(t.changes).toEqual([]);

    // The calendar page shows it as a sales call, and the rep can say it is not one.
    const [ev] = (await t.call(t.rep, 'GET', 'cal1', 'events')).body.events;
    expect(ev).toMatchObject({ decision: { record: false, reason: 'no_link' }, salesCall: true, bot: null });
    expect((await t.call(t.rep, 'POST', 'cal1', 'sales', { sales: false }, 'ev1')).status).toBe(200);
    expect((await t.bookings())[0]!.on).toBe(false);
    expect((await t.call(t.rep, 'POST', 'cal1', 'sales', { sales: null }, 'ev1')).status).toBe(200);
    expect((await t.bookings())[0]!.on).toBe(true);
    expect((await t.call(t.rep, 'POST', 'cal1', 'skip', { scope: 'event' }, 'ev1')).status).toBe(200);
    expect((await t.bookings())[0]!.on).toBe(false);
  });

  it('books two phone calls at the same time as two bookings', async () => {
    const t = await calendarOnly();
    expect((await t.sync(booked(PHONE, 'dana@roofing.test'), booked({ ...PHONE, id: 'ev2' }, 'pat@hvac.test'))).created).toBe(2);
    expect((await t.bookings()).map((b) => b.email).sort()).toEqual(['dana@roofing.test', 'pat@hvac.test']);
  });

  it('makes no booking from a team meeting, a repeating one, an all-day event or a personal appointment', async () => {
    const t = await calendarOnly();
    await t.sync(
      booked({ ...PHONE, id: 'team' }, 'sam@acme-automation.test'),
      booked({ ...PHONE, id: 'weekly' }, 'coach@coaching.test', { recurringEventId: 'coach' }),
      booked({ ...PHONE, id: 'trip' }, 'host@venue.test', { start: { date: '2026-12-18' } }),
      gEvent({ ...PHONE, id: 'dentist', raw: { summary: 'Dentist', status: 'confirmed' } }),
    );
    expect(await t.bookings()).toEqual([]);
  });

  it.each([['video', {}], ['phone', PHONE]])('moves and cancels a %s call with its event', async (_kind, over) => {
    const t = await calendarOnly();
    await t.sync(booked(over, 'dana@roofing.test'));
    const id = t.created[0]!;
    const later = { ...over, start_time: '2026-12-19T17:00:00Z', end_time: '2026-12-19T17:30:00Z' };
    await t.sync(booked(later, 'dana@roofing.test'));
    expect(await t.bookings()).toEqual([expect.objectContaining({ id, at: '2026-12-19T17:00:00.000Z', on: true })]);
    await t.sync(booked({ ...later, is_deleted: true }, 'dana@roofing.test'));
    expect(await t.bookings()).toEqual([expect.objectContaining({ id, on: false })]);
    expect(t.changes).toEqual([[id, 'moved'], [id, 'cancelled']]);
    expect(t.created).toEqual([id]);
  });

  it.each([['video', {}], ['phone', PHONE]])('cancels a %s call when the guest declines, and brings it back when they accept', async (_kind, over) => {
    const t = await calendarOnly();
    const answer = (responseStatus: string) => ({ attendees: [{ email: REP, self: true, responseStatus: 'accepted' }, { email: 'dana@roofing.test', responseStatus }] });
    await t.sync(booked(over, 'dana@roofing.test'));
    await t.sync(booked(over, 'dana@roofing.test', answer('declined')));
    expect((await t.bookings()).map((b) => b.on)).toEqual([false]);
    await t.sync(booked(over, 'dana@roofing.test', answer('accepted')));
    expect((await t.bookings()).map((b) => b.on)).toEqual([true]);
    expect(t.created).toHaveLength(1);
  });

  it('gives a phone call that gains a meeting link the event\'s bot, and takes it off again when the link goes', async () => {
    const t = await calendarOnly();
    await t.sync(booked(PHONE, 'dana@roofing.test'));
    const id = t.created[0]!;
    await t.db.execute({ sql: "INSERT INTO calls (id, booking_id, status, note, created_at) VALUES ('c1', ?, 'no_bot', 'No link', 'x')", args: [id] });
    const call = async () => (await t.db.execute("SELECT status, bot_id, note FROM calls WHERE id = 'c1'")).rows[0];
    await t.sync(booked({}, 'dana@roofing.test'));
    expect(await call()).toMatchObject({ status: 'scheduled', bot_id: 'bot-ev1' });
    expect((await t.bookings())[0]).toMatchObject({ id, link: 'https://meet.google.com/abc-defg-hij' });
    await t.sync(booked(PHONE, 'dana@roofing.test'));
    expect(await call()).toMatchObject({ status: 'no_bot', bot_id: null, note: expect.stringContaining('no meeting link') });
    expect(t.created).toEqual([id]);
  });

  it.each([['video', {}], ['phone', PHONE]])('takes one removed %s call off the calendar with its bot, not later ones with that guest, and undo brings it back', async (_kind, over) => {
    const t = await calendarOnly();
    const later = booked({ ...over, id: 'ev2', start_time: '2026-12-21T15:00:00Z', end_time: '2026-12-21T15:30:00Z' }, 'dana@roofing.test');
    await t.sync(booked(over, 'dana@roofing.test'), later);
    const removal = bookingRemoval({ db: t.db, orgId: t.org.id, calendars: t.svc, now: () => NOW });
    const state = async () => (await t.db.execute('SELECT cancelled_at, hidden FROM bookings ORDER BY starts_at')).rows.map((b) => [b.cancelled_at === null, b.hidden]);
    const id = (await t.bookings())[0]!.id;

    expect(await removal.remove([id], 'removed')).toBe(true);
    expect(await state()).toEqual([[false, 'removed'], [true, null]]);
    expect((await t.db.execute('SELECT email FROM not_sales_guests')).rows).toEqual([]);
    if (_kind === 'video') expect(t.fake.log.at(-1)).toBe('unbot ev1');
    // Later syncs leave it off.
    await t.sync(booked({ ...over, start_time: '2026-12-18T16:00:00Z' }, 'dana@roofing.test'), later);
    expect(await state()).toEqual([[false, 'removed'], [true, null]]);

    expect(await removal.restore([id])).toBe(true);
    expect(await state()).toEqual([[true, null], [true, null]]);
    if (_kind === 'video') expect((await t.bots())[0]).toMatchObject({ event_id: 'ev1', status: 'scheduled' });
  });

  it('rules out later calls with a guest when a call is removed as no sales call', async () => {
    const t = await calendarOnly();
    await t.sync(booked({}, 'dana@roofing.test'), booked({ id: 'ev2', start_time: '2026-12-21T15:00:00Z', end_time: '2026-12-21T15:30:00Z' }, 'dana@roofing.test'));
    const removal = bookingRemoval({ db: t.db, orgId: t.org.id, calendars: t.svc, now: () => NOW });
    const hidden = async () => (await t.db.execute('SELECT hidden FROM bookings ORDER BY starts_at')).rows.map((b) => b.hidden);
    const id = (await t.bookings())[0]!.id;
    await removal.remove([id], 'not_sales');
    expect(await hidden()).toEqual(['not_sales', 'not_sales']);
    await removal.restore([id]);
    expect(await hidden()).toEqual([null, null]);
    expect((await t.bookings()).every((b) => b.on)).toBe(true);
  });

  it('keeps a call listed when the calendar service does not answer', async () => {
    const t = await calendarOnly();
    await t.sync(booked({}, 'dana@roofing.test'));
    const id = (await t.bookings())[0]!.id;
    const calendars = { get: t.svc.get, markSales: () => Promise.reject(new Error('Recall is down')) };
    await expect(bookingRemoval({ db: t.db, orgId: t.org.id, calendars, now: () => NOW }).remove([id], 'removed')).rejects.toThrow('Recall is down');
    expect((await t.db.execute('SELECT hidden, cancelled_at FROM bookings')).rows).toEqual([expect.objectContaining({ hidden: null, cancelled_at: null })]);
  });

  describe('recorded another way', () => {
    const DANA = 'dana@roofing.test';
    /** Reads the calendar with one booked call, its bot shared with its call row, and a way to set how it is recorded. */
    async function booked1() {
      const t = await calendarOnly();
      await t.sync(booked({}, DANA));
      const id = (await t.bookings())[0]!.id;
      const own: string[] = [];
      const recall = { createBot: async () => (own.push('create'), { id: 'own' }) as never, deleteBot: async (bot: string) => void own.push(`delete ${bot}`) };
      const deps = { control: t.server.control, recall, publicUrl: PUBLIC_URL, now: () => NOW };
      await bookingBot(deps).first(t.org.id, id);
      const recordBy = bookingRecordBy({ ...deps, calendars: t.svc });
      return {
        ...t,
        id,
        own,
        deps,
        set: (by: RecordBy) => recordBy(t.org.id, id, by),
        call: async () => (await t.db.execute('SELECT status, bot_id, note FROM calls')).rows[0],
        log: () => t.fake.log.filter((l) => /^(un)?bot /.test(l)).map((l) => l.split(' ')[0]),
      };
    }

    it.each(['computer', 'none'] as const)('takes the bot off (%s) but keeps the call, and the bot again brings back one', async (by) => {
      const t = await booked1();
      expect(await t.call()).toMatchObject({ status: 'scheduled', bot_id: 'bot-ev1' });
      expect(await t.set(by)).toMatchObject({ status: 'no_bot' });
      expect(t.log()).toEqual(['bot', 'unbot']);
      expect((await t.bots())[0]).toMatchObject({ status: 'removed' });
      expect(await t.call()).toMatchObject({ status: 'no_bot', bot_id: null });
      expect(await t.bookings()).toMatchObject([{ id: t.id, on: true }]);
      const [ev] = await t.svc.upcoming(t.org.id, (await t.svc.list(t.org.id, null))[0]!);
      expect(ev).toMatchObject({ decision: { record: false, reason: by === 'computer' ? 'on_computer' : 'not_recorded' }, salesCall: true });

      expect(await t.set('bot')).toMatchObject({ status: 'scheduled' });
      await t.set('bot');
      await t.sync(booked({}, DANA));
      expect(t.log()).toEqual(['bot', 'unbot', 'bot']);
      expect(await t.call()).toMatchObject({ status: 'scheduled', bot_id: 'bot-ev1' });
      expect(t.own).toEqual([]);
    });

    it('keeps the choice when the meeting moves, gets a new link, or is called off and on again', async () => {
      const t = await booked1();
      await t.set('computer');
      const later = { start_time: '2026-12-18T17:00:00Z', end_time: '2026-12-18T17:30:00Z' };
      await t.sync(booked(later, DANA));
      expect((await t.bookings())[0]).toMatchObject({ id: t.id, at: '2026-12-18T17:00:00.000Z', on: true });
      await t.sync(booked({ ...later, meeting_url: 'https://meet.google.com/new-link-abc' }, DANA));
      expect((await t.bookings())[0]).toMatchObject({ link: 'https://meet.google.com/new-link-abc' });
      await t.sync(booked({ ...later, ...PHONE }, DANA));
      await t.sync(booked({ ...later, is_deleted: true }, DANA));
      expect((await t.bookings())[0]).toMatchObject({ on: false });
      await t.sync(booked(later, DANA));
      expect((await t.bookings())[0]).toMatchObject({ on: true });
      expect(t.log()).toEqual(['bot', 'unbot']);
      expect(await t.call()).toMatchObject({ status: 'no_bot', bot_id: null });
      // The bot again goes to the meeting's new time.
      await t.set('bot');
      expect((await t.bots())[0]).toMatchObject({ status: 'scheduled', starts_at: later.start_time });
      expect(t.own).toEqual([]);
    });

    it("holds on a teammate's calendar that shows the meeting later", async () => {
      const t = await booked1();
      await t.set('none');
      await t.sync(booked({}, DANA), booked({ id: 'ev2' }, DANA));
      expect(t.log()).toEqual(['bot', 'unbot']);
      expect((await t.bookings())).toHaveLength(1);
      expect((await t.db.execute({ sql: 'SELECT status FROM calendar_bots WHERE booking_id = ?', args: [t.id] })).rows).toMatchObject([{ status: 'removed' }, { status: 'removed' }]);
    });

    it('leaves the call as it was when the bot could not be taken off', async () => {
      const t = await booked1();
      t.fake.recall.deleteCalendarEventBot = () => Promise.reject(new Error('Recall is down'));
      await expect(t.set('none')).rejects.toThrow('Recall is down');
      expect((await t.db.execute('SELECT record_by FROM bookings')).rows[0]!.record_by).toBeNull();
      expect(await t.call()).toMatchObject({ status: 'scheduled', bot_id: 'bot-ev1' });
      expect((await t.bots())[0]).toMatchObject({ status: 'scheduled' });
    });
  });
});
