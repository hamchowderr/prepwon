/** A rep adds a bot to a booked call that has none, over the route, with Recall stubbed. */
import { describe, expect, it } from 'vitest';

import type { ControlDb } from '@prepwon/db';

import { bookingBot } from '../src/bookings/bot.ts';
import { insertBooking } from '../src/bookings/intake.ts';
import { PUBLIC_URL, signIn, testServer } from './helpers.ts';

const HOUR = 60 * 60_000;
const MEET = 'https://meet.google.com/abc-defg-hij';

async function setup(options: { meetingUrl?: string; startsIn?: number; cap?: string; status?: 'no_bot' | 'failed' | 'scheduled' | 'pending' | null } = {}) {
  const sent: string[] = [];
  let refuse = false;
  const recall = {
    createBot: async (input: { meetingUrl: string }) => {
      sent.push(input.meetingUrl);
      if (refuse) throw new Error('Recall refused');
      return { id: `bot-${sent.length}` } as never;
    },
  };
  const usage = options.cap ? { check: async () => ({ message: options.cap! }) as never } : undefined;
  let control: ControlDb;
  const server = await testServer({
    addBot: (orgId, bookingId) => bookingBot({ control, recall, publicUrl: PUBLIC_URL, usage }).retry(orgId, bookingId),
  });
  control = server.control;
  const org = await control.createOrg({ name: 'Acme Sales' });
  const rep = await signIn(server, 'rep@acme.test');
  const stranger = await signIn(server, 'stranger@else.test');
  await control.addMember(org.id, rep.userId, 'member');
  const db = await control.openOrgDb(org.id);
  const startAt = new Date(Date.now() + (options.startsIn ?? 24 * HOUR)).toISOString();
  const bookingId = (await insertBooking(
    db,
    { prospectEmail: 'ada@roofing.test', prospectName: 'Ada Lee', website: 'https://roofing.test', meetingUrl: options.meetingUrl ?? MEET, startAt },
    'tool:1',
    () => new Date(),
  ))!;
  if (options.status !== null) {
    await db.execute({ sql: "INSERT INTO calls (id, booking_id, status, note, created_at) VALUES ('call-1', ?, ?, 'old', 'x')", args: [bookingId, options.status ?? 'no_bot'] });
  }
  const add = async (body: unknown = {}, cookie = rep.cookie, id = bookingId) => {
    const res = await server.handlers.addBot(
      new Request(`${PUBLIC_URL}/x`, { method: 'POST', headers: { cookie, 'content-type': 'application/json' }, body: JSON.stringify(body) }),
      org.id,
      id,
    );
    return { status: res.status, body: (await res.json()) as Record<string, unknown> };
  };
  const call = async () => (await db.execute('SELECT status, bot_id, note FROM calls')).rows;
  return { add, call, db, bookingId, sent, stranger, refuse: (v: boolean) => (refuse = v) };
}

describe('adding a bot to a call', () => {
  it('sends one bot to a call that had none, and a second press sends no other', async () => {
    const t = await setup();
    expect(await t.add()).toEqual({ status: 200, body: { status: 'scheduled', note: null } });
    expect(await t.add()).toEqual({ status: 200, body: { status: 'scheduled', note: null } });
    expect(t.sent).toEqual([MEET]);
    expect(await t.call()).toMatchObject([{ status: 'scheduled', bot_id: 'bot-1', note: null }]);
  });

  it('sends one bot when two people press at once', async () => {
    const t = await setup();
    await Promise.all([t.add(), t.add()]);
    expect(t.sent).toHaveLength(1);
  });

  it('works before the report has made the call row', async () => {
    const t = await setup({ status: null });
    expect((await t.add()).body.status).toBe('scheduled');
    expect(await t.call()).toHaveLength(1);
  });

  it('leaves a bot that is being set up alone', async () => {
    const t = await setup({ status: 'pending' });
    expect((await t.add()).body.status).toBe('pending');
    expect(t.sent).toEqual([]);
  });

  it('says a bot failed, and can be tried again', async () => {
    const t = await setup({ status: 'failed' });
    t.refuse(true);
    expect((await t.add()).body).toEqual({ status: 'failed', note: 'The meeting bot could not be scheduled.' });
    t.refuse(false);
    expect((await t.add()).body.status).toBe('scheduled');
  });

  it('asks for a link when there is none, refuses other links, and keeps the one given', async () => {
    const t = await setup({ meetingUrl: '' });
    expect(await t.add()).toMatchObject({ status: 409, body: { error: 'no_link' } });
    expect(await t.add({ meetingUrl: 'https://example.com/room' })).toMatchObject({ status: 422, body: { error: 'bad_link' } });
    expect(t.sent).toEqual([]);
    expect((await t.add({ meetingUrl: ` ${MEET} ` })).body.status).toBe('scheduled');
    expect((await t.db.execute('SELECT meeting_url FROM bookings')).rows[0]!.meeting_url).toBe(MEET);
  });

  it('never replaces a link that works', async () => {
    const t = await setup();
    await t.add({ meetingUrl: 'https://zoom.us/j/999' });
    expect(t.sent).toEqual([MEET]);
  });

  it('stops at the monthly cap and says so', async () => {
    const t = await setup({ cap: 'The notetaker minutes for this month are used up.' });
    expect((await t.add()).body).toEqual({ status: 'no_bot', note: 'The notetaker minutes for this month are used up.' });
    expect(t.sent).toEqual([]);
  });

  it('refuses a meeting that is over or cancelled, an unknown call, and people outside the company', async () => {
    const over = await setup({ startsIn: -2 * HOUR });
    expect(await over.add()).toMatchObject({ status: 409, body: { error: 'over' } });
    const t = await setup();
    expect((await t.add({}, t.stranger.cookie)).status).toBe(404);
    expect((await t.add({}, '')).status).toBe(401);
    expect((await t.add({}, undefined, 'nope')).status).toBe(404);
    await t.db.execute("UPDATE bookings SET cancelled_at = 'x'");
    expect(await t.add()).toMatchObject({ status: 409, body: { error: 'cancelled' } });
    expect([...over.sent, ...t.sent]).toEqual([]);
  });
});
