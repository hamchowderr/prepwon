import { join } from 'node:path';

import { LibSQLStore } from '@mastra/libsql';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { createMastra } from '../src/app.ts';
import { createDailyWorkflow, type DailyCheck, runDailyChecks } from '../src/notices/daily.ts';
import { type NewNotice, noticeStore } from '../src/notices/store.ts';
import { tempDir, testServer } from './helpers.ts';

const NOW = new Date('2026-12-28T16:00:00Z');
const due = (key: string, more: object = {}) => ({ key, userId: null, kind: 'usage_cap' as const, text: `About ${key}`, link: null, ...more });

async function setup() {
  const { control, handlers } = await testServer();
  const a = await control.createOrg({ name: 'Org A' });
  const b = await control.createOrg({ name: 'Org B' });
  const notices = noticeStore(control);
  const run = (checks: DailyCheck[], notify: (orgId: string, notice: NewNotice) => ReturnType<typeof notices.add> = (orgId, notice) => notices.add(orgId, notice)) =>
    runDailyChecks({ control, notify, checks, now: () => NOW });
  const texts = async (orgId: string) => (await notices.list(orgId, 'rep')).map((n) => n.text).sort();
  return { control, handlers, a, b, notices, run, texts };
}

describe('the daily check', () => {
  afterEach(() => vi.restoreAllMocks());

  it('sends what is due to each org once, however often it runs', async () => {
    const { a, b, run, texts } = await setup();
    const check: DailyCheck = async ({ orgId }) => (orgId === a.id ? [due('one'), due('two')] : [due('one')]);
    expect(await run([check])).toBe(3);
    expect(await run([check])).toBe(0);
    expect(await texts(a.id)).toEqual(['About one', 'About two']);
    expect(await texts(b.id)).toEqual(['About one']);
  });

  it('sends one notice when two servers run at the same time', async () => {
    const { a, run, texts } = await setup();
    const check: DailyCheck = async ({ orgId }) => (orgId === a.id ? [due('one')] : []);
    const sent = await Promise.all([run([check]), run([check])]);
    expect(sent[0] + sent[1]).toBe(1);
    expect(await texts(a.id)).toEqual(['About one']);
  });

  it('gives a check its org, its database and the Pacific day', async () => {
    const { control, a, b } = await setup();
    const seen: string[] = [];
    const check: DailyCheck = async ({ db, orgId, today }) => {
      expect(db).toBe(await control.openOrgDb(orgId));
      seen.push(`${orgId} ${today}`);
      return [];
    };
    await runDailyChecks({ control, notify: noticeStore(control).add, checks: [check], now: () => new Date('2026-12-28T07:59:00Z') });
    expect(seen.sort()).toEqual([`${a.id} 2026-12-27`, `${b.id} 2026-12-27`].sort());
  });

  it('keeps going when one check or one org fails', async () => {
    const { a, b, run, texts } = await setup();
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const broken: DailyCheck = async ({ orgId }) => {
      if (orgId === a.id) throw new Error('no such table');
      return [due('from broken')];
    };
    expect(await run([broken, async () => [due('fine')]])).toBe(3);
    expect(await texts(a.id)).toEqual(['About fine']);
    expect(await texts(b.id)).toEqual(['About fine', 'About from broken']);
    expect(errors).toHaveBeenCalledWith(expect.stringContaining('no such table'));
  });

  it('tries again the next day when a notice could not be sent, and still sends the others', async () => {
    const { a, notices, run, texts } = await setup();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const check: DailyCheck = async ({ orgId }) => (orgId === a.id ? [due('one'), due('two')] : []);
    const failsOne = (orgId: string, notice: NewNotice) => (notice.text === 'About one' ? Promise.reject(new Error('down')) : notices.add(orgId, notice));
    expect(await run([check], failsOne)).toBe(1);
    expect(await texts(a.id)).toEqual(['About two']);
    expect(await run([check])).toBe(1);
    expect(await texts(a.id)).toEqual(['About one', 'About two']);
  });

  it('prepares a notice once, before it goes, and sends it even when that fails', async () => {
    const { a, run, texts } = await setup();
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const before: string[][] = [];
    const prepare = vi.fn(async () => void before.push(await texts(a.id)));
    const fails = vi.fn(async () => Promise.reject(new Error('no draft')));
    const check: DailyCheck = async ({ orgId }) => (orgId === a.id ? [due('one', { prepare }), due('two', { prepare: fails })] : []);
    await run([check]);
    await run([check]);
    expect(prepare).toHaveBeenCalledTimes(1);
    expect(fails).toHaveBeenCalledTimes(1);
    expect(before).toEqual([[]]);
    expect(await texts(a.id)).toEqual(['About one', 'About two']);
    expect(errors).toHaveBeenCalledWith(expect.stringContaining('no draft'));
  });

  it('is on the server schedule for 8 AM Pacific and runs as a workflow', async () => {
    const { control, handlers, a, texts } = await setup();
    const check: DailyCheck = async ({ orgId }) => (orgId === a.id ? [due('one')] : []);
    const dailyWorkflow = createDailyWorkflow({ control, notify: noticeStore(control).add, checks: [check], now: () => NOW });
    const mastra = createMastra(handlers, { dailyWorkflow, storage: new LibSQLStore({ id: 'daily-test', url: `file:${join(tempDir(), 'mastra.db')}` }) });
    await mastra.startWorkers();
    try {
      const saved = await mastra.schedules.list();
      expect(saved).toEqual([expect.objectContaining({ cron: '0 8 * * *', timezone: 'America/Los_Angeles', status: 'active', workflowId: 'daily' })]);
      const run = await mastra.getWorkflow('daily').createRun();
      expect(await run.start({ inputData: {} })).toMatchObject({ status: 'success', result: { sent: 1 } });
      expect(await texts(a.id)).toEqual(['About one']);
    } finally {
      await mastra.stopWorkers();
    }
  });
});
