import { join } from 'node:path';

import { afterEach, expect, it } from 'vitest';

import { type Confirmed, NOTHING_CONFIRMED } from '@prepwon/domain';
import { confirmStore, type ControlDb, openControlDb } from '../src/index.ts';
import { tempDir } from './helpers.ts';

const opened: ControlDb[] = [];
afterEach(() => {
  for (const c of opened.splice(0)) c.close();
});

it('keeps what was confirmed for one booking, and changes no other table', async () => {
  const dir = tempDir();
  const control = openControlDb({ url: `file:${join(dir, 'control.db')}`, dataDir: join(dir, 'orgs') });
  opened.push(control);
  await control.migrate();
  const db = await control.openOrgDb((await control.createOrg({ name: 'Acme' })).id);
  for (const id of ['b1', 'b2']) await db.execute({ sql: "INSERT INTO bookings (id, created_at, payload) VALUES (?, 'x', '{}')", args: [id] });
  const tables = (await db.execute("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'")).rows.map((r) => String(r.name));
  const counts = async () => Object.fromEntries(await Promise.all(tables.map(async (t) => [t, Number((await db.execute(`SELECT count(*) AS n FROM "${t}"`)).rows[0]!.n)] as const)));
  const before = await counts();

  const store = confirmStore(db);
  expect(await store.read('b1')).toEqual(NOTHING_CONFIRMED);
  const first: Confirmed = { ticked: ['booked'], notes: { booked: 'Two missed leaks' }, enquiries: null };
  const next: Confirmed = { ticked: ['enquiries'], notes: {}, enquiries: { count: 40, per: 'week' } };
  expect(await store.save('b1', first, 'u1')).toBe(true);
  expect(await store.save('b1', next, 'u2')).toBe(true);
  expect(await store.read('b1')).toEqual(next);
  expect(await store.read('b2')).toEqual(NOTHING_CONFIRMED);
  expect(await store.save('missing', first, 'u1')).toBe(false);
  // No email, notice or message is queued: the answers are the only thing written.
  expect(await counts()).toEqual({ ...before, confirm_calls: 1 });
});
