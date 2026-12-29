import { join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import { type ControlDb, lastCallFor, openControlDb } from '../src/index.ts';
import { tempDir } from './helpers.ts';

const opened: ControlDb[] = [];
afterEach(() => {
  for (const c of opened.splice(0)) c.close();
});

async function orgDb() {
  const dir = tempDir();
  const control = openControlDb({ url: `file:${join(dir, 'control.db')}`, dataDir: join(dir, 'orgs') });
  opened.push(control);
  await control.migrate();
  const db = await control.openOrgDb((await control.createOrg({ name: 'Acme' })).id);
  const book = (id: string, day: number, email: string, website = '', cancelled: string | null = null) =>
    db.execute({
      sql: "INSERT INTO bookings (id, created_at, payload, prospect_email, prospect_website, starts_at, cancelled_at) VALUES (?, 'x', '{}', ?, ?, ?, ?)",
      args: [id, email, website, `2026-12-${String(day).padStart(2, '0')}T15:00:00Z`, cancelled],
    });
  const notes = (id: string, value: object, status = 'ready') =>
    db.execute({ sql: "INSERT INTO call_notes (id, source, booking_id, bot_id, status, notes, created_at, updated_at) VALUES (?, 'booking', ?, 'b', ?, ?, 'x', 'x')", args: [`n-${id}`, id, status, JSON.stringify(value)] });
  const live = async (callId: string, said: object) => {
    await db.execute({ sql: "INSERT INTO live_calls (id, source, state, created_at, updated_at) VALUES (?, 'booking', ?, 'x', 'x')", args: [callId, JSON.stringify({ said })] });
  };
  return { db, book, notes, live };
}

const agreed = { goal: 'Full crews', agreed: ['We send a plan'], nextSteps: [], openQuestions: ['Who signs?'] };

describe('lastCallFor', () => {
  it('finds nothing on a first call', async () => {
    const t = await orgDb();
    await t.book('b1', 10, 'dana@ridge.test');
    await t.book('later', 12, 'dana@ridge.test');
    await t.notes('later', agreed);
    expect(await lastCallFor(t.db, 'b1')).toBeNull();
    expect(await lastCallFor(t.db, 'missing')).toBeNull();
  });

  it('brings what was agreed, what is open, their numbers and the page, matched by email', async () => {
    const t = await orgDb();
    await t.book('b1', 10, 'Dana@Ridge.test');
    await t.book('b2', 17, 'dana@ridge.test');
    await t.notes('b1', { ...agreed, answered: [{ question: 'Who answers?', answer: 'Nobody' }] });
    await t.db.execute({ sql: "INSERT INTO reports (id, booking_id, status, content, created_at, updated_at) VALUES ('r1', 'b1', 'ready', ?, 'x', 'x')", args: [JSON.stringify({ problems: [{ ask: 'Who answers?', usual: 'missed-calls' }] })] });
    await t.db.execute("INSERT INTO calls (id, booking_id, status, created_at) VALUES ('c1', 'b1', 'scheduled', 'x')");
    await t.live('c1', { leads: { value: 720, quote: '60 a month', at: 9 } });
    await t.db.execute("INSERT INTO follow_ups (booking_id, status, created_at, updated_at) VALUES ('b1', 'published', 'x', 'x')");
    for (const at of ['2026-12-11', '2026-12-12']) await t.db.execute({ sql: "INSERT INTO follow_up_events (booking_id, kind, at) VALUES ('b1', 'open', ?)", args: [at] });

    expect(await lastCallFor(t.db, 'b2')).toEqual({
      bookingId: 'b1',
      at: '2026-12-10T15:00:00Z',
      goal: 'Full crews',
      agreed: ['We send a plan'],
      open: ['Who signs?'],
      numbers: [{ key: 'leads', value: 720, quote: '60 a month', on: '2026-12-10T15:00:00Z' }],
      answered: [{ question: 'Who answers?', answer: 'Nobody' }],
      settled: ['missed-calls'],
      heard: { problem: null, numbers: [{ key: 'leads', value: 720, per: null }], agreed: ['We send a plan'] },
      page: { opens: 2, lastOpenedAt: '2026-12-12', acceptedBy: null },
    });
  });

  it("reads the live call kept under a calendar event's bot, and keeps older numbers the last call did not repeat", async () => {
    const t = await orgDb();
    for (const [id, day] of [['b1', 3], ['b2', 10], ['b3', 17]] as const) {
      await t.book(id, day, 'dana@ridge.test');
      await t.db.execute({ sql: "INSERT INTO calendar_bots (id, event_id, calendar_id, status, booking_id, created_at, updated_at) VALUES (?, ?, 'cal', 'scheduled', ?, 'x', 'x')", args: [`cb-${id}`, `e-${id}`, id] });
    }
    await t.live('cb-b1', { leads: { value: 500, quote: 'old', at: 1 }, sale: { value: 6000, quote: 'six grand', at: 2 } });
    await t.live('cb-b2', { leads: { value: 720, quote: 'new', at: 1 } });
    const last = await lastCallFor(t.db, 'b3');
    expect(last).toMatchObject({ bookingId: 'b2', page: null });
    expect(last!.numbers.map((n) => [n.key, n.value])).toEqual([['leads', 720], ['sale', 6000]]);
    // The recap keeps to the last call itself.
    expect(last!.heard).toEqual({ problem: null, numbers: [{ key: 'leads', value: 720, per: null }], agreed: [] });
  });

  it('matches a colleague by website, and leaves out cancelled, empty and other calls', async () => {
    const t = await orgDb();
    await t.book('b1', 8, 'dana@ridge.test', 'https://www.ridge.test');
    await t.notes('b1', agreed);
    await t.book('other', 9, 'ann@gmail.com', 'https://other.test');
    await t.notes('other', agreed);
    await t.book('off', 10, 'dana@ridge.test', 'https://ridge.test', '2026-12-09');
    await t.notes('off', agreed);
    await t.book('noshow', 11, 'dana@ridge.test', 'https://ridge.test');
    await t.notes('noshow', agreed, 'failed');
    await t.book('b2', 17, 'lee@gmail.com', 'https://ridge.test/');
    expect((await lastCallFor(t.db, 'b2'))?.bookingId).toBe('b1');
    // Two guests with no website are not the same business.
    await t.book('b3', 18, 'kim@gmail.com');
    expect(await lastCallFor(t.db, 'b3')).toBeNull();
  });
});
