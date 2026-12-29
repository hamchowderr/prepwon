import { join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import { type ControlDb, openControlDb, whyBookedStore } from '../src/index.ts';
import { tempDir } from './helpers.ts';

const opened: ControlDb[] = [];
afterEach(() => {
  for (const c of opened.splice(0)) c.close();
});

async function setup() {
  const dir = tempDir();
  const control = openControlDb({ url: `file:${join(dir, 'control.db')}`, dataDir: join(dir, 'orgs') });
  opened.push(control);
  await control.migrate();
  const org = async (name: string) => {
    const db = await control.openOrgDb((await control.createOrg({ name })).id);
    const call = async (id: string, day: number, heard: { notes?: string | null; live?: string; bot?: string }, stage: string | null = null) => {
      await db.execute({ sql: "INSERT INTO bookings (id, created_at, payload, prospect_email, starts_at) VALUES (?, 'x', json_object('prospectName', ?), 'a@b.co', ?)", args: [id, `Owner ${id}`, `2026-12-0${day}T15:00:00Z`] });
      if (heard.notes !== undefined) await db.execute({ sql: "INSERT INTO call_notes (id, source, booking_id, bot_id, status, notes, created_at, updated_at) VALUES (?, 'booking', ?, 'b', 'ready', ?, 'x', 'x')", args: [`n-${id}`, id, JSON.stringify({ booked: heard.notes })] });
      if (heard.live) {
        await db.execute({ sql: "INSERT INTO calls (id, booking_id, status, created_at) VALUES (?, ?, 'scheduled', 'x')", args: [`c-${id}`, id] });
        await db.execute({ sql: "INSERT INTO live_calls (id, source, state, created_at, updated_at) VALUES (?, 'booking', ?, 'x', 'x')", args: [`c-${id}`, JSON.stringify({ booked: { quote: heard.live, at: 3 } })] });
      }
      if (stage) await db.execute({ sql: "INSERT INTO deals (booking_id, stage, updated_by, created_at, updated_at) VALUES (?, ?, 'u1', 'x', 'x')", args: [id, stage] });
    };
    return { store: whyBookedStore(db), call };
  };
  return { ours: await org('Ours'), theirs: await org('Theirs') };
}

describe('whyBookedStore', () => {
  it('lists the reasons as said, newest first, with how each call ended, and leaves out a call with none', async () => {
    const { ours } = await setup();
    await ours.call('1', 1, { notes: 'A friend told me' }, 'won');
    await ours.call('2', 2, { notes: 'I saw your video', live: 'saw a video' }, 'not_fit');
    await ours.call('3', 3, { notes: null }, 'won');
    await ours.call('4', 4, {});
    await ours.call('5', 5, { live: 'My phone broke' });
    // Notes with no reason still leave what the live call heard.
    await ours.call('6', 6, { notes: null, live: 'We lost an owner' }, 'lost');
    expect((await ours.store.list()).map((r) => [r.bookingId, r.reason, r.stage, r.who])).toEqual([
      ['6', 'We lost an owner', 'lost', 'Owner 6'],
      ['5', 'My phone broke', null, 'Owner 5'],
      ['2', 'I saw your video', 'not_fit', 'Owner 2'],
      ['1', 'A friend told me', 'won', 'Owner 1'],
    ]);
  });

  it('changes a reason, and takes one off the list', async () => {
    const { ours } = await setup();
    await ours.call('1', 1, { notes: 'A friend told me' });
    await ours.call('2', 2, { notes: null });
    expect(await ours.store.change('1', 'Referred by a client', 'u1')).toBe(true);
    expect(await ours.store.change('1', 'Referred by a past client', 'u2')).toBe(true);
    expect(await ours.store.list()).toMatchObject([{ reason: 'Referred by a past client', edited: true }]);
    expect(await ours.store.change('1', null, 'u1')).toBe(true);
    expect(await ours.store.list()).toEqual([]);
    // One already off the list, one with no reason, and no such call.
    for (const id of ['1', '2', '9']) expect(await ours.store.change(id, 'x', 'u1')).toBe(false);
    expect(await ours.store.list()).toEqual([]);
  });

  it('keeps one agency’s list from another', async () => {
    const { ours, theirs } = await setup();
    await ours.call('1', 1, { notes: 'A friend told me' });
    expect(await theirs.store.list()).toEqual([]);
    expect(await theirs.store.change('1', 'Mine now', 'u2')).toBe(false);
    expect(await ours.store.list()).toMatchObject([{ reason: 'A friend told me', edited: false }]);
  });
});
