import { join } from 'node:path';

import { answersByKind } from '@prepwon/domain';
import { afterEach, describe, expect, it } from 'vitest';

import { answerStore, type ControlDb, openControlDb } from '../src/index.ts';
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
    const call = async (id: string, day: number, pushbacks: unknown, stage: string | null = null) => {
      const args = { id, day: `2026-12-${String(day).padStart(2, '0')}T15:00:00Z` };
      await db.execute({ sql: "INSERT INTO bookings (id, created_at, payload, prospect_email, starts_at) VALUES (?, 'x', json_object('prospectName', ?), 'a@b.co', ?)", args: [id, `Owner ${id}`, args.day] });
      await db.execute({ sql: "INSERT INTO call_notes (id, source, booking_id, bot_id, status, review, created_at, updated_at) VALUES (?, 'booking', ?, 'b', 'ready', ?, 'x', 'x')", args: [`n-${id}`, id, pushbacks === null ? null : JSON.stringify({ pushbacks })] });
      if (stage) await db.execute({ sql: "INSERT INTO deals (booking_id, stage, updated_by, created_at, updated_at) VALUES (?, ?, 'u1', 'x', 'x')", args: [id, stage] });
    };
    return { store: answerStore(db), call };
  };
  return { ours: await org('Ours'), theirs: await org('Theirs') };
}

const price = (line: number, rep: string | null) => ({ kind: 'price', line, owner: 'That is a lot.', rep });

describe('answerStore', () => {
  it('gathers the pushbacks of every reviewed call, with who it was and how the deal went', async () => {
    const { ours } = await setup();
    await ours.call('1', 1, [price(3, 'What would it need to bring in?')], 'won');
    await ours.call('2', 2, [price(5, null), { kind: 'think', line: 9, owner: 'Let me think.', rep: 'About what?' }], 'lost');
    await ours.call('3', 3, null);
    await ours.call('4', 4, [{ kind: 'gone', line: 1, owner: 'x', rep: 'y' }]);
    const list = await ours.store.pushbacks();
    expect(list.map((p) => [p.callId, p.kind, p.who, p.stage])).toEqual([['n-2', 'price', 'Owner 2', 'lost'], ['n-2', 'think', 'Owner 2', 'lost'], ['n-1', 'price', 'Owner 1', 'won']]);
    // The two calls with the same kind come together, the won one first.
    expect(answersByKind(list).map((k) => [k.kind, k.won, k.heard.map((p) => p.callId)])).toEqual([['price', 1, ['n-1', 'n-2']], ['think', 0, ['n-2']]]);
  });

  it('saves a reply from a call as the answer to its kind, replaces it, and goes back', async () => {
    const { ours } = await setup();
    await ours.call('1', 1, [price(3, 'What would it need to bring in?')]);
    await ours.call('2', 2, [price(5, 'Shall we start smaller?'), price(8, null)]);
    expect(await ours.store.answers()).toEqual({});
    expect(await ours.store.save('n-1', 3, 'u1')).toBe(true);
    expect(await ours.store.save('n-2', 5, 'u2')).toBe(true);
    expect(await ours.store.answers()).toEqual({ price: 'Shall we start smaller?' });
    // Not a pushback, one nobody replied to, and no such call.
    for (const [call, line] of [['n-2', 6], ['n-2', 8], ['n-9', 3]] as const) expect(await ours.store.save(call, line, 'u1')).toBe(false);
    await ours.store.clear('price');
    expect(await ours.store.answers()).toEqual({});
  });

  it('keeps one agency’s list and answers from another', async () => {
    const { ours, theirs } = await setup();
    await ours.call('1', 1, [price(3, 'What would it need to bring in?')]);
    await ours.store.save('n-1', 3, 'u1');
    expect(await theirs.store.pushbacks()).toEqual([]);
    expect(await theirs.store.answers()).toEqual({});
    expect(await theirs.store.save('n-1', 3, 'u2')).toBe(false);
  });
});
