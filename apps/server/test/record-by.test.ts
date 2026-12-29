/** A rep sets how a booked call is recorded, over the route, with Recall stubbed. Calls on a calendar are in calendar.test.ts. */
import { describe, expect, it } from 'vitest';

import type { ControlDb } from '@prepwon/db';

import { bookingBot } from '../src/bookings/bot.ts';
import { bookingChanges } from '../src/bookings/changes.ts';
import { insertBooking } from '../src/bookings/insert.ts';
import { bookingRecordBy } from '../src/bookings/record-by.ts';
import { PUBLIC_URL, signIn, testServer } from './helpers.ts';

const at = (hours: number) => new Date(Date.now() + hours * 3_600_000).toISOString();

async function setup(startsIn = 24) {
  const log: string[] = [];
  let made = 0;
  let down = false;
  let whileSending: (() => Promise<unknown>) | null = null;
  const recall = {
    createBot: async () => {
      const id = `bot-${++made}`;
      log.push(`create ${id}`);
      await whileSending?.();
      return { id } as never;
    },
    deleteBot: async (id: string) => {
      if (down) throw new Error('Recall is down');
      log.push(`delete ${id}`);
    },
  };
  let control: ControlDb;
  const deps = () => ({ control, recall, publicUrl: PUBLIC_URL });
  const server = await testServer({ recordBy: (orgId, id, by) => bookingRecordBy(deps())(orgId, id, by) });
  control = server.control;
  const org = await control.createOrg({ name: 'Acme Sales' });
  const rep = await signIn(server, 'rep@acme.test');
  const stranger = await signIn(server, 'stranger@else.test');
  await control.addMember(org.id, rep.userId, 'member');
  const db = await control.openOrgDb(org.id);
  const id = (await insertBooking(
    db,
    { prospectEmail: 'ada@roofing.test', prospectName: 'Ada Lee', website: 'https://roofing.test', meetingUrl: 'https://meet.google.com/abc-defg-hij', startAt: at(startsIn) },
    'tool:1',
    () => new Date(),
  ))!;
  const set = async (by: unknown, cookie = rep.cookie, bookingId = id) => {
    const res = await server.handlers.recordBy(
      new Request(`${PUBLIC_URL}/x`, { method: 'POST', headers: { cookie, 'content-type': 'application/json' }, body: JSON.stringify({ by }) }),
      org.id,
      bookingId,
    );
    return { status: res.status, body: (await res.json()) as Record<string, unknown> };
  };
  return {
    set,
    db,
    log,
    stranger,
    first: () => bookingBot(deps()).first(org.id, id),
    move: async (hours: number) => {
      await db.execute({ sql: 'UPDATE bookings SET starts_at = ? WHERE id = ?', args: [at(hours), id] });
      await bookingChanges(deps())(org.id, id, 'moved');
    },
    call: async () => (await db.execute('SELECT status, bot_id, note FROM calls')).rows[0],
    choice: async () => (await db.execute('SELECT record_by FROM bookings')).rows[0]!.record_by,
    breakRecall: () => (down = true),
    duringSend: (f: () => Promise<unknown>) => (whileSending = f),
  };
}

describe('how a call is recorded', () => {
  it.each(['computer', 'none'])('removes the bot for %s, keeps it off when the call moves, and brings back one', async (by) => {
    const t = await setup();
    await t.first();
    expect(await t.set(by)).toMatchObject({ status: 200, body: { status: 'no_bot' } });
    expect(await t.call()).toMatchObject({ status: 'no_bot', bot_id: null });
    await t.move(48);
    expect(t.log).toEqual(['create bot-1', 'delete bot-1']);
    expect(await t.choice()).toBe(by);
    expect((await t.set('bot')).body).toEqual({ status: 'scheduled', note: null });
    await t.set('bot');
    expect(t.log).toEqual(['create bot-1', 'delete bot-1', 'create bot-2']);
    expect(await t.choice()).toBeNull();
  });

  it('is kept by a report that ends after the choice', async () => {
    const t = await setup();
    await t.set('computer');
    expect(await t.first()).toMatchObject({ status: 'no_bot', note: expect.stringContaining('on a computer') });
    expect(t.log).toEqual([]);
  });

  it('removes a bot that was being sent while the rep chose', async () => {
    const t = await setup();
    t.duringSend(() => t.set('none'));
    expect(await t.first()).toMatchObject({ status: 'no_bot' });
    expect(t.log).toEqual(['create bot-1', 'delete bot-1']);
    expect(await t.call()).toMatchObject({ status: 'no_bot', bot_id: null });
  });

  it('changes nothing when Recall does not answer', async () => {
    const t = await setup();
    await t.first();
    t.breakRecall();
    expect((await t.set('none')).status).toBe(502);
    expect(await t.choice()).toBeNull();
    expect(await t.call()).toMatchObject({ status: 'scheduled', bot_id: 'bot-1' });
  });

  it('refuses strangers, unknown calls and ways, and calls that are over or cancelled', async () => {
    const t = await setup();
    expect((await t.set('none', '')).status).toBe(401);
    expect((await t.set('none', t.stranger.cookie)).status).toBe(404);
    expect((await t.set('none', undefined, 'nope')).status).toBe(404);
    expect((await t.set('phone')).status).toBe(400);
    await t.db.execute("UPDATE bookings SET cancelled_at = 'x'");
    expect(await t.set('none')).toMatchObject({ status: 409, body: { error: 'cancelled' } });
    expect(await (await setup(-2)).set('none')).toMatchObject({ status: 409, body: { error: 'over' } });
  });
});
