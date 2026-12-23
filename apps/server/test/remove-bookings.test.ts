/** A rep takes calls off their lists and puts them back, over the route. Calls on a calendar are in calendar.test.ts. */
import { describe, expect, it } from 'vitest';

import { bookingBot } from '../src/bookings/bot.ts';
import { applyIntake, insertBooking } from '../src/bookings/intake.ts';
import { PUBLIC_URL, signIn, testServer } from './helpers.ts';

const HOUR = 60 * 60_000;
const at = (hours: number) => new Date(Date.now() + hours * HOUR).toISOString();
const booking = (startAt: string) => ({ prospectEmail: 'ada@roofing.test', prospectName: 'Ada Lee', website: 'https://roofing.test', meetingUrl: 'https://meet.google.com/abc-defg-hij', startAt });

async function setup() {
  const changes: [string, string][] = [];
  const server = await testServer({ onBookingChange: async (_org, id, change) => void changes.push([id, change]) });
  const org = await server.control.createOrg({ name: 'Acme Sales' });
  const rep = await signIn(server, 'rep@acme.test');
  const stranger = await signIn(server, 'stranger@else.test');
  await server.control.addMember(org.id, rep.userId, 'member');
  const db = await server.control.openOrgDb(org.id);
  const book = async (key: string, hours: number) => (await insertBooking(db, booking(at(hours)), key, () => new Date()))!;
  const ids = { next: await book('id:next', 24), past: await book('id:past', -48), off: await book('id:off', 30) };
  await db.execute({ sql: "UPDATE bookings SET cancelled_at = 'x' WHERE id = ?", args: [ids.off] });
  const send = async (body: unknown, cookie = rep.cookie, method = 'POST') =>
    (await server.handlers.removeBookings(new Request(`${PUBLIC_URL}/x`, { method, headers: { cookie, 'content-type': 'application/json' }, body: JSON.stringify(body) }), org.id)).status;
  const hidden = async () => {
    const rows = (await db.execute('SELECT id, hidden FROM bookings')).rows;
    return Object.fromEntries(Object.entries(ids).map(([name, id]) => [name, rows.find((r) => r.id === id)!.hidden]));
  };
  return { server, org, db, ids, send, hidden, changes, stranger };
}

describe('removing calls', () => {
  it('hides them, keeps their data, and puts them back', async () => {
    const t = await setup();
    const ids = [t.ids.past, t.ids.off];
    expect(await t.send({ ids })).toBe(200);
    expect(await t.hidden()).toEqual({ next: null, past: 'removed', off: 'removed' });
    expect((await t.db.execute('SELECT id FROM bookings')).rows).toHaveLength(3);
    expect(await t.send({ ids, undo: true })).toBe(200);
    expect(await t.hidden()).toEqual({ next: null, past: null, off: null });
    // The cancelled one is still cancelled, and no bot was touched.
    expect((await t.db.execute({ sql: 'SELECT cancelled_at FROM bookings WHERE id = ?', args: [t.ids.off] })).rows[0]!.cancelled_at).toBe('x');
    expect(t.changes).toEqual([]);
  });

  it('takes the bot off a call still coming up, and undo gives it back', async () => {
    const t = await setup();
    await t.send({ ids: [t.ids.next], notSales: true });
    expect((await t.hidden()).next).toBe('not_sales');
    await t.send({ ids: [t.ids.next] });
    expect((await t.hidden()).next).toBe('not_sales');
    // A report still being researched ends without a bot.
    const bot = bookingBot({ control: t.server.control, recall: { createBot: () => Promise.reject(new Error('no bot expected')) }, publicUrl: PUBLIC_URL });
    expect(await bot.first(t.org.id, t.ids.next)).toMatchObject({ status: 'no_bot', note: 'The call was removed.' });
    await t.send({ ids: [t.ids.next], undo: true });
    expect(t.changes).toEqual([[t.ids.next, 'cancelled'], [t.ids.next, 'moved']]);
  });

  it('stays removed when the booking tool then moves or cancels it', async () => {
    const t = await setup();
    await t.send({ ids: [t.ids.next] });
    const hooks = { created: () => {}, changed: () => {} };
    const moved = await applyIntake(t.db, { event: 'moved', booking: { ...booking(at(50)), bookingId: 'next' }, replaces: null, toolBookingId: null }, hooks);
    expect(moved).toMatchObject({ status: 'moved', bookingId: t.ids.next });
    expect((await t.hidden()).next).toBe('removed');
    await applyIntake(t.db, { event: 'cancelled-unread', toolBookingId: 'next' }, hooks);
    expect((await t.hidden()).next).toBe('removed');
  });

  it('refuses strangers, unknown calls and an empty list, and then removes nothing', async () => {
    const t = await setup();
    expect(await t.send({ ids: [t.ids.past] }, '')).toBe(401);
    expect(await t.send({ ids: [t.ids.past] }, t.stranger.cookie)).toBe(404);
    expect(await t.send({ ids: [t.ids.past, 'nope'] })).toBe(404);
    expect(await t.send({ ids: [] })).toBe(400);
    expect(await t.hidden()).toEqual({ next: null, past: null, off: null });
  });
});
