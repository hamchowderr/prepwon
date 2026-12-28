import { join } from 'node:path';

import { describe, expect, it, vi } from 'vitest';

import { cleanEmail, type LaterDeps, laterEmailAgent } from '../src/followup/later.ts';
import { followUpStore, pageFilesFromEnv } from '../src/followup/store.ts';
import { runDailyChecks } from '../src/notices/daily.ts';
import { quietDeals } from '../src/notices/quiet.ts';
import { noticeStore } from '../src/notices/store.ts';
import { SECRET, signIn, tempDir, testServer } from './helpers.ts';

const NOW = new Date('2026-12-28T16:00:00Z');
const GOOD = { subject: 'The Friday calls', body: 'Hi Dana,\n\nYou said the phone rings out every Friday while the crew is on a roof, and nobody calls those people back.\n\nWho picks up on Fridays now?\n\nSam' };

async function setup(answer: () => Promise<{ object: unknown }> = async () => ({ object: GOOD })) {
  const server = await testServer();
  const { control } = server;
  const { userId } = await signIn(server, 'sam@agency.example', 'Sam Rivera');
  const org = await control.createOrg({ name: 'Acme Automation' });
  const db = await control.openOrgDb(org.id);
  const generate = vi.fn(answer);
  const deps: LaterDeps = { control, files: pageFilesFromEnv({}, join(tempDir(), 'pages')), emailAgent: { generate } as unknown as LaterDeps['emailAgent'], secret: SECRET, appUrl: 'https://app.prepwon.test' };
  const notices = noticeStore(control);
  const run = (now = NOW) => runDailyChecks({ control, notify: notices.add, checks: [quietDeals(deps)], now: () => now });
  const book = (id: string, more: { hidden?: boolean; cancelled?: boolean } = {}) =>
    db.execute({
      sql: "INSERT INTO bookings (id, created_at, payload, prospect_email, starts_at, hidden, cancelled_at) VALUES (?, 'x', ?, ?, '2026-12-10T15:00:00Z', ?, ?)",
      args: [id, JSON.stringify({ prospectName: 'Dana Ortiz' }), `${id}@ridge.example`, more.hidden ? 'removed' : null, more.cancelled ? '2026-12-11' : null],
    });
  const deal = (id: string, stage: string, nextAt: string | null, by = userId) =>
    db.execute({
      sql: `INSERT INTO deals (booking_id, stage, next_step, next_at, updated_by, created_at, updated_at) VALUES (?, ?, 'Pick a start day', ?, ?, 'x', 'x')
            ON CONFLICT (booking_id) DO UPDATE SET stage = excluded.stage, next_at = excluded.next_at`,
      args: [id, stage, nextAt, by],
    });
  const page = async (id: string, publishedAt: string, acceptedAt: string | null = null) => {
    await followUpStore(db, deps.files, org.id).save(id, { version: 1, headline: 'Every call answered', intro: '', sections: [], lines: [], total: null, from: 'Acme Automation', to: { name: 'Dana Ortiz', company: 'Ridge Roofing Co' } });
    await db.execute({ sql: "UPDATE follow_ups SET status = 'published', published_at = ?, accepted_at = ? WHERE booking_id = ?", args: [publishedAt, acceptedAt, id] });
  };
  const mine = () => notices.list(org.id, userId);
  const email = async (id: string) => (await db.execute({ sql: "SELECT subject, body FROM later_emails WHERE booking_id = ? AND kind = 'quiet'", args: [id] })).rows[0] as unknown as { subject: string; body: string } | undefined;
  return { db, org, run, book, deal, page, mine, email, generate, deps, userId };
}

describe('quiet deals', () => {
  it('gives the rep one notice and an email when the next step has passed, not one a day', async () => {
    const { run, book, deal, mine, email, generate } = await setup();
    await book('bk1');
    await deal('bk1', 'open', '2026-12-27');
    expect(await run()).toBe(1);
    expect(await run(new Date('2026-12-29T16:00:00Z'))).toBe(0);
    expect(await mine()).toEqual([expect.objectContaining({ kind: 'deal_quiet', text: 'Dana Ortiz has gone quiet. The next step was due Dec 27. A new email is ready to send.', link: '/app/report/bk1' })]);
    expect(await email('bk1')).toEqual(GOOD);
    expect(generate).toHaveBeenCalledTimes(1);
    expect(String((generate.mock.calls as unknown[][])[0]![0])).toContain('Pick a start day');
  });

  it('gives a new notice when a later day the rep set passes too', async () => {
    const { run, book, deal } = await setup();
    await book('bk1');
    await deal('bk1', 'open', '2026-12-27');
    await run();
    await deal('bk1', 'open', '2026-12-30');
    expect(await run()).toBe(0);
    expect(await run(new Date('2026-12-31T16:00:00Z'))).toBe(1);
  });

  it('waits until the day is over', async () => {
    const { run, book, deal } = await setup();
    await book('bk1');
    await deal('bk1', 'open', '2026-12-28');
    expect(await run()).toBe(0);
  });

  it('gives one notice for a page out five days with no accept, with its link in the email', async () => {
    const { run, book, page, email, db } = await setup();
    await book('old');
    await page('old', '2026-12-23T10:00:00Z');
    await book('new');
    await page('new', '2026-12-24T10:00:00Z');
    expect(await run()).toBe(1);
    expect(await run()).toBe(0);
    expect((await email('old'))!.body).toMatch(/\n\nhttps:\/\/app\.prepwon\.test\/f\/[^\n]+\n\nSam$/);
    expect((await db.execute('SELECT booking_id FROM later_emails')).rows).toHaveLength(1);
  });

  it('counts the next step, not the page, when a day is set', async () => {
    const { run, book, page, deal } = await setup();
    await book('later');
    await page('later', '2026-12-01T10:00:00Z');
    await deal('later', 'open', '2027-01-10');
    await book('both');
    await page('both', '2026-12-01T10:00:00Z');
    await deal('both', 'open', '2026-12-20');
    expect(await run()).toBe(1);
  });

  it('gives none for a won, lost or accepted deal, or a call taken off the list', async () => {
    const { run, book, page, deal, generate } = await setup();
    for (const stage of ['won', 'lost']) {
      await book(stage);
      await deal(stage, stage, '2026-12-20');
      await page(stage, '2026-12-01T10:00:00Z');
    }
    await book('accepted');
    await page('accepted', '2026-12-01T10:00:00Z', '2026-12-02T10:00:00Z');
    await book('hidden', { hidden: true });
    await deal('hidden', 'open', '2026-12-20');
    await book('cancelled', { cancelled: true });
    await deal('cancelled', 'open', '2026-12-20');
    expect(await run()).toBe(0);
    expect(generate).not.toHaveBeenCalled();
  });

  it('takes prices and promises out of what the model wrote', async () => {
    const body = 'Hi Dana,\n\nYou said Fridays are when the phone rings out and nobody has time to call back. It is only $500. We guarantee more jobs. You will win back 20% of them.\n\nWho picks up on Fridays when the whole crew is out?\n\nSam';
    const { run, book, deal, email } = await setup(async () => ({ object: { subject: 'Save $500 today', body } }));
    await book('bk1');
    await deal('bk1', 'open', '2026-12-20');
    await run();
    expect(await email('bk1')).toEqual({
      subject: 'Is this still on your list?',
      body: 'Hi Dana,\n\nYou said Fridays are when the phone rings out and nobody has time to call back.\n\nWho picks up on Fridays when the whole crew is out?\n\nSam',
    });
  });

  it.each([
    ['the model fails', async () => Promise.reject(new Error('no allowance left'))],
    ['nothing useful is left', async () => ({ object: { subject: 'Offer', body: 'Hi Dana,\n\nIt is $500.\n\nSam' } })],
  ])('saves a plain email when %s', async (_, answer) => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { run, book, deal, email } = await setup(answer);
    await book('bk1');
    await deal('bk1', 'open', '2026-12-20');
    expect(await run()).toBe(1);
    expect((await email('bk1'))!.body).toBe('Hi Dana,\n\nI went back over my notes from our call. Is what we talked about still something you want to sort out?\n\nIf the timing changed, tell me what works for you.\n\nSam Rivera');
    vi.restoreAllMocks();
  });

  it('writes it with the real agent and counts the work toward the org', async () => {
    const { db, org, book, deal, email, deps } = await setup();
    await book('bk1');
    await deal('bk1', 'open', '2026-12-20');
    const counted: string[] = [];
    const metered = <T>(id: string, fn: () => Promise<T>) => (counted.push(id), fn());
    const [due] = await quietDeals({ ...deps, emailAgent: laterEmailAgent, metered })({ db, orgId: org.id, now: NOW, today: '2026-12-28' });
    await due!.prepare!();
    expect(counted).toEqual([org.id]);
    expect((await email('bk1'))!.subject).toBe('The calls on Fridays');
  });
});

describe('cleanEmail', () => {
  it('keeps plain sentences and drops amounts, shares and promised results', () => {
    expect(cleanEmail('Your crew will be back on Monday. We will double your leads. There is no risk. Is Tuesday good?')).toEqual(['Your crew will be back on Monday. Is Tuesday good?']);
    expect(cleanEmail("You'll get more customers. I promise.")).toEqual([]);
  });
});
