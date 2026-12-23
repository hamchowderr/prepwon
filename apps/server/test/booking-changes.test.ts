/**
 * A booking that moves or is cancelled after its bot was scheduled: the
 * booking's own bot is replaced or removed through a stubbed Recall client,
 * and a bot shared with the rep's calendar is left to Recall.
 */
import { describe, expect, it } from 'vitest';

import { bookingChanges } from '../src/bookings/changes.ts';
import { insertBooking } from '../src/bookings/intake.ts';
import { PUBLIC_URL, testServer } from './helpers.ts';

const NOW = new Date('2026-12-16T12:00:00Z');
const booking = {
  prospectEmail: 'ada@example-roofing.com',
  prospectName: 'Ada Lee',
  website: 'https://example-roofing.com',
  meetingUrl: 'https://meet.google.com/abc-defg-hij',
  startAt: '2026-12-18T15:00:00Z',
};

function stubRecall(fail: { create?: boolean } = {}) {
  const log: string[] = [];
  const recall = {
    createBot: async (input: { meetingUrl: string; joinAt?: Date }) => {
      log.push(`create ${input.meetingUrl} ${input.joinAt?.toISOString()}`);
      if (fail.create) throw new Error('Recall refused');
      return { id: 'bot-new' } as Awaited<ReturnType<import('@prepwon/meetings').RecallClient['createBot']>>;
    },
    deleteBot: async (id: string) => {
      log.push(`delete ${id}`);
    },
  };
  return { log, recall };
}

async function setup(recall: ReturnType<typeof stubRecall>['recall'] | null) {
  const server = await testServer();
  const org = await server.control.createOrg({ name: 'Acme Sales', website: 'https://acme.test' });
  const db = await server.control.openOrgDb(org.id);
  const bookingId = (await insertBooking(db, booking, 'tool:1', () => NOW))!;
  await db.execute({
    sql: "INSERT INTO calls (id, booking_id, status, bot_id, join_at, hook_secret, created_at) VALUES ('call-1', ?, 'scheduled', 'bot-old', '2026-12-18T14:58:00.000Z', 'h', ?)",
    args: [bookingId, NOW.toISOString()],
  });
  const changed = bookingChanges({ control: server.control, recall: recall as never, publicUrl: PUBLIC_URL, now: () => NOW });
  const call = async () => (await db.execute("SELECT status, bot_id, join_at, note FROM calls WHERE id = 'call-1'")).rows[0];
  return { db, org, bookingId, changed, call };
}

describe('booking changes', () => {
  it('replaces the booking’s own bot with one at the new time when the booking moves', async () => {
    const { log, recall } = stubRecall();
    const t = await setup(recall);
    await t.db.execute({ sql: 'UPDATE bookings SET starts_at = ? WHERE id = ?', args: ['2026-12-19T17:00:00.000Z', t.bookingId] });
    await t.changed(t.org.id, t.bookingId, 'moved');
    expect(log).toEqual(['delete bot-old', 'create https://meet.google.com/abc-defg-hij 2026-12-19T16:58:00.000Z']);
    expect(await t.call()).toMatchObject({ status: 'scheduled', bot_id: 'bot-new', join_at: '2026-12-19T16:58:00.000Z', note: null });
  });

  it('removes the booking’s own bot when the booking is cancelled', async () => {
    const { log, recall } = stubRecall();
    const t = await setup(recall);
    await t.changed(t.org.id, t.bookingId, 'cancelled');
    expect(log).toEqual(['delete bot-old']);
    expect(await t.call()).toMatchObject({ status: 'no_bot', bot_id: null, note: 'The meeting was cancelled.' });
  });

  it('marks the call failed when the moved bot cannot be sent', async () => {
    const t = await setup(stubRecall({ create: true }).recall);
    await t.changed(t.org.id, t.bookingId, 'moved');
    expect(await t.call()).toMatchObject({ status: 'failed', bot_id: null, note: 'The meeting moved and the bot could not be rescheduled.' });
  });

  it('leaves a bot shared with the rep’s calendar to Recall', async () => {
    const { log, recall } = stubRecall();
    const t = await setup(recall);
    await t.db.execute({
      sql: `INSERT INTO calendar_bots (id, event_id, calendar_id, status, bot_id, meeting_url, starts_at, created_at, updated_at, booking_id)
            VALUES ('cb1', 'ev1', 'cal1', 'scheduled', 'cal-bot-2', 'https://meet.google.com/abc-defg-hij', '2026-12-19T17:00:00Z', 'x', 'x', ?)`,
      args: [t.bookingId],
    });
    await t.db.execute({ sql: 'UPDATE bookings SET starts_at = ? WHERE id = ?', args: ['2026-12-19T17:00:00.000Z', t.bookingId] });
    await t.changed(t.org.id, t.bookingId, 'moved');
    expect(log).toEqual([]);
    expect(await t.call()).toMatchObject({ status: 'scheduled', join_at: '2026-12-19T17:00:00.000Z' });
    await t.changed(t.org.id, t.bookingId, 'cancelled');
    expect(log).toEqual([]);
    expect(await t.call()).toMatchObject({ status: 'no_bot', note: 'The meeting was cancelled.' });
  });

  it('gives a call that had no bot one when its meeting comes back on', async () => {
    const { log, recall } = stubRecall();
    const t = await setup(recall);
    await t.changed(t.org.id, t.bookingId, 'cancelled');
    await t.changed(t.org.id, t.bookingId, 'moved');
    expect(log).toEqual(['delete bot-old', 'create https://meet.google.com/abc-defg-hij 2026-12-18T14:58:00.000Z']);
    expect(await t.call()).toMatchObject({ status: 'scheduled', bot_id: 'bot-new', note: null });
  });

  it('shares the calendar’s bot again when a skipped meeting is put back', async () => {
    const { log, recall } = stubRecall();
    const t = await setup(recall);
    await t.db.execute("UPDATE calls SET status = 'no_bot', bot_id = NULL, note = 'The meeting was cancelled.'");
    await t.db.execute({
      sql: `INSERT INTO calendar_bots (id, event_id, calendar_id, status, bot_id, meeting_url, starts_at, created_at, updated_at, booking_id)
            VALUES ('cb1', 'ev1', 'cal1', 'scheduled', 'cal-bot-3', 'https://meet.google.com/abc-defg-hij', '2026-12-18T15:00:00Z', 'x', 'x', ?)`,
      args: [t.bookingId],
    });
    await t.changed(t.org.id, t.bookingId, 'moved');
    expect(log).toEqual([]);
    expect(await t.call()).toMatchObject({ status: 'scheduled', bot_id: 'cal-bot-3' });
  });
});
