import { join } from 'node:path';

import { type DealResults, exampleFor } from '@prepwon/domain';
import { afterEach, describe, expect, it } from 'vitest';

import { type ControlDb, openControlDb, pastWorkStore, resultsStore } from '../src/index.ts';
import { tempDir } from './helpers.ts';

const opened: ControlDb[] = [];
afterEach(() => {
  for (const c of opened.splice(0)) c.close();
});

/** One won deal, `b2`, after an earlier call `b1` with the same owner. */
async function wonDeal(industry: string | null = 'Dental') {
  const dir = tempDir();
  const control = openControlDb({ url: `file:${join(dir, 'control.db')}`, dataDir: join(dir, 'orgs') });
  opened.push(control);
  await control.migrate();
  const db = await control.openOrgDb((await control.createOrg({ name: 'Acme' })).id);
  const call = async (id: string, startsAt: string, said: object) => {
    await db.execute({ sql: "INSERT INTO bookings (id, created_at, payload, prospect_email, starts_at) VALUES (?, 'x', '{}', 'dana@dental.test', ?)", args: [id, startsAt] });
    await db.execute({ sql: "INSERT INTO calls (id, booking_id, status, created_at) VALUES (?, ?, 'scheduled', 'x')", args: [`c-${id}`, id] });
    await db.execute({ sql: "INSERT INTO live_calls (id, source, state, created_at, updated_at) VALUES (?, 'booking', ?, 'x', 'x')", args: [`c-${id}`, JSON.stringify({ said })] });
  };
  await call('b1', '2026-10-20T15:00:00Z', { leads: { value: 720, quote: '60 a month', at: 9 }, conv: { value: 0.2, quote: 'one in five', at: 20 } });
  // An evening call in California is the next day in UTC.
  await call('b2', '2026-11-03T04:00:00Z', { conv: { value: 0.3, quote: 'three in ten', at: 5 } });
  await db.execute({ sql: "INSERT INTO reports (id, booking_id, status, content, created_at, updated_at) VALUES ('r', 'b2', 'ready', ?, 'x', 'x')", args: [JSON.stringify({ industry })] });
  await db.execute("INSERT INTO deals (booking_id, stage, reason, updated_by, created_at, updated_at) VALUES ('b2', 'won', 'x', 'u', '2026-11-05', '2026-11-05')");
  return { db, results: resultsStore(db), work: pastWorkStore(db) };
}

const LEADS = { key: 'leads', before: 720, beforeAt: '2026-10-20', after: null, afterAt: null } as const;
const CONV = { key: 'conv', before: 0.3, beforeAt: '2026-11-02', after: null, afterAt: null } as const;
const after = (agreedOn: string | null): DealResults => ({ numbers: [LEADS, { ...CONV, after: 0.42, afterAt: '2026-12-08' }], business: 'A dentist in Ohio', did: 'Missed calls get a text', agreedOn });

describe('resultsStore', () => {
  it('keeps the numbers from their calls with the day of each, even after the calls are gone', async () => {
    const t = await wonDeal();
    expect((await t.results.read('b2')).numbers).toEqual([LEADS, CONV]);
    await t.results.keep('b2');
    await t.db.execute('DELETE FROM live_calls');
    await t.results.keep('b2');
    expect(await t.results.read('b2')).toEqual({ numbers: [LEADS, CONV], business: '', did: '', agreedOn: null });
  });

  it('keeps nothing for a deal that is not won, and saves none', async () => {
    const t = await wonDeal();
    await t.db.execute("UPDATE deals SET stage = 'lost'");
    await t.results.keep('b2');
    expect((await t.db.execute('SELECT * FROM deal_results')).rows).toEqual([]);
    expect(await t.results.save('b2', after('2026-12-09'))).toBe('Only a won deal keeps results.');
    expect(await t.work.list()).toEqual([]);
  });

  it('becomes past work only with permission, once, and leaves when it is taken back', async () => {
    const t = await wonDeal();
    const typed = { playbook: 'dental', business: 'Typed', did: 'x', result: 'y', url: null };
    await t.work.save([typed]);
    expect(await t.results.save('b2', after(null))).toBeNull();
    expect(await t.work.list()).toEqual([typed]);

    await t.results.save('b2', after('2026-12-09'));
    expect(await t.results.save('b2', after('2026-12-09'))).toBeNull();
    const shared = { playbook: 'dental', business: 'A dentist in Ohio', did: 'Missed calls get a text', result: 'Leads who become customers went from 30% to 42% in 36 days', url: null, from: 'b2' };
    const list = await t.work.list();
    expect(list).toEqual([shared, typed]);
    expect(exampleFor('Dental', list)).toMatchObject({ own: true, business: 'A dentist in Ohio' });

    await t.results.save('b2', after(null));
    expect(await t.work.list()).toEqual([typed]);
    // A Settings page left open from before saves the old list; the result still stays out.
    await t.work.save(list);
    expect(await t.work.list()).toEqual([typed]);
  });

  it('refuses to share a result when the report names no industry, and saves nothing', async () => {
    const t = await wonDeal(null);
    expect(await t.results.save('b2', after('2026-12-09'))).toContain('names no industry');
    expect((await t.results.read('b2')).agreedOn).toBeNull();
  });
});
