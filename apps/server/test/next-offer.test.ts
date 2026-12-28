import { join } from 'node:path';

import { describe, expect, it, vi } from 'vitest';

import type { LaterDeps } from '../src/followup/later.ts';
import { followUpStore, pageFilesFromEnv } from '../src/followup/store.ts';
import { runDailyChecks } from '../src/notices/daily.ts';
import { nextOffers } from '../src/notices/next-offer.ts';
import { noticeStore } from '../src/notices/store.ts';
import { SECRET, signIn, tempDir, testServer } from './helpers.ts';

const NOW = new Date('2026-12-28T16:00:00Z');
const LONG_AGO = '2026-11-20T10:00:00Z';
const SERVICES = [['text', 'Missed-Call Text Back', 'leads', 1200], ['quotes', 'Quote Follow-Up', 'conv', 2200], ['back', 'Past-Customer Reactivation', 'tx', 1500]] as const;
type Id = (typeof SERVICES)[number][0];

async function setup() {
  const server = await testServer();
  const { control } = server;
  const { userId } = await signIn(server, 'sam@agency.example', 'Sam Rivera');
  const org = await control.createOrg({ name: 'Acme Automation' });
  const db = await control.openOrgDb(org.id);
  for (const [id, name, lever, price] of SERVICES)
    await db.execute({ sql: "INSERT INTO services (id, name, lever, does, price, created_at, updated_at) VALUES (?, ?, ?, 'Does it.', ?, 'x', 'x')", args: [id, name, lever, price] });
  const generate = vi.fn(async (_prompt: string) => ({ object: { service: 0, subject: 'Your open quotes', body: 'Hi Dana,\n\nOn our first call you said open quotes die in the truck because nobody has time to chase them.\n\nShould we look at that next?\n\nSam' } }));
  const deps: LaterDeps = { control, files: pageFilesFromEnv({}, join(tempDir(), 'pages')), emailAgent: { generate } as unknown as LaterDeps['emailAgent'], secret: SECRET, appUrl: 'https://app.prepwon.test' };
  const notices = noticeStore(control);
  const run = (now = NOW) => runDailyChecks({ control, notify: notices.add, checks: [nextOffers(deps)], now: () => now });

  /** A client whose first call confirmed missed calls and quiet quotes. */
  const win = async (id: string, bought: Id[], { at = LONG_AGO, stage = 'won', email = `${id}@ridge.example`, confirmed = true, shared = true, or = [] as Id[] } = {}) => {
    await db.execute({ sql: "INSERT INTO bookings (id, created_at, payload, prospect_email, starts_at) VALUES (?, 'x', ?, ?, '2026-11-10T15:00:00Z')", args: [id, JSON.stringify({ prospectName: 'Dana Ortiz' }), email] });
    const found = confirmed ? { rep: 'What happens?', owner: 'It dies in my truck.' } : null;
    const review = { repPercent: 40, numbers: [], nextStep: null, pushbacks: [], problems: [{ lever: 'leads', text: 'Calls go unanswered.', question: 'q', found }, { lever: 'conv', text: 'Quotes go quiet.', question: 'q', found }, { lever: 'tx', text: 'Past customers are not called.', question: 'q', found: null }] };
    await db.execute({ sql: "INSERT INTO call_notes (id, source, booking_id, user_id, bot_id, status, review, created_at, updated_at) VALUES (?, 'booking', ?, ?, 'bot', 'ready', ?, 'x', 'x')", args: [`n-${id}`, id, userId, JSON.stringify(review)] });
    const linesOf = (ids: Id[]) => ids.map((b) => ({ serviceId: b, name: SERVICES.find((s) => s[0] === b)![1], price: 1 }));
    const second = or.length ? { second: { names: ['Start Small', 'Full Plan'] as [string, string], lines: linesOf(or), total: 1 } } : {};
    await followUpStore(db, deps.files, org.id).save(id, { version: 1, headline: 'Plan', intro: '', sections: [], lines: linesOf(bought), total: 1, ...second, from: 'Acme Automation', to: { name: 'Dana Ortiz', company: 'Ridge Roofing Co' } });
    if (shared) await db.execute({ sql: "UPDATE follow_ups SET status = 'published', published_at = ? WHERE booking_id = ?", args: [at, id] });
    await db.execute({ sql: "INSERT INTO deals (booking_id, stage, updated_by, created_at, updated_at) VALUES (?, ?, ?, ?, ?)", args: [id, stage, userId, at, at] });
  };
  const offers = async () => (await db.execute("SELECT booking_id, about FROM later_emails WHERE kind = 'next_offer' ORDER BY booking_id")).rows.map((r) => [r.booking_id, r.about]);
  return { db, run, win, offers, generate, mine: () => notices.list(org.id, userId) };
}

describe('the next offer', () => {
  it('suggests the service for the gap that is left, once for the win', async () => {
    const { db, run, win, offers, generate, mine } = await setup();
    await win('bk1', ['text']);
    expect(await run()).toBe(1);
    expect(await run(new Date('2027-01-28T16:00:00Z'))).toBe(0);
    expect(await offers()).toEqual([['bk1', 'Quote Follow-Up']]);
    expect(await mine()).toEqual([expect.objectContaining({ kind: 'next_offer', link: '/app/report/bk1', text: 'Dana Ortiz may be ready for one more service. They described a problem on the first call that nothing they bought works on. An email is ready to send.' })]);
    expect(generate).toHaveBeenCalledTimes(1);
    const prompt = generate.mock.calls[0]![0];
    expect(prompt).toContain('Quotes go quiet.');
    expect(prompt).toContain('It dies in my truck.');
    // Their page lists what they bought, so the email does not link to it.
    expect(prompt).toContain('There is no page to link to.');
    expect((await db.execute('SELECT body FROM later_emails')).rows[0]!.body).not.toContain('http');
  });

  it('lets the model pick a better fit, only from what they have not bought', async () => {
    const { run, win, offers, generate } = await setup();
    const { object } = await generate('');
    generate.mockClear();
    generate.mockResolvedValueOnce({ object: { ...object, service: 1 } }).mockResolvedValueOnce({ object: { ...object, service: 7 } });
    await win('bk1', ['text']);
    await win('bk2', ['text']);
    expect(await run()).toBe(2);
    expect(generate.mock.calls[0]![0]).toContain('<services>\n0 Quote Follow-Up: Does it.\n1 Past-Customer Reactivation: Does it.\n</services>');
    expect(await offers()).toEqual([['bk1', 'Past-Customer Reactivation'], ['bk2', 'Quote Follow-Up']]);
  });

  it('gives none when no gap is left, or none was confirmed on the call', async () => {
    const { run, win } = await setup();
    await win('all', ['text', 'quotes']);
    await win('quiet', ['text'], { confirmed: false });
    expect(await run()).toBe(0);
  });

  it('never suggests what was in either way to start when the rep closed the deal without a pick', async () => {
    const { run, win, offers } = await setup();
    await win('bk1', ['text'], { or: ['text', 'quotes'] });
    expect(await run()).toBe(0);
    expect(await offers()).toEqual([]);
  });

  it('never suggests what the client bought in another deal', async () => {
    const { run, win, offers } = await setup();
    await win('first', ['text'], { email: 'dana@ridge.example' });
    await win('second', ['quotes'], { email: 'Dana@Ridge.example' });
    expect(await run()).toBe(0);
    expect(await offers()).toEqual([]);
  });

  it('waits four weeks, and leaves out open and lost deals and wins without a shared page', async () => {
    const { run, win, offers } = await setup();
    await win('recent', ['text'], { at: '2026-12-10T10:00:00Z' });
    await win('open', ['text'], { stage: 'open' });
    await win('lost', ['text'], { stage: 'lost' });
    await win('draft', ['text'], { shared: false });
    expect(await run()).toBe(0);
    expect(await run(new Date('2027-01-08T16:00:00Z'))).toBe(1);
    expect(await offers()).toEqual([['recent', 'Quote Follow-Up']]);
  });

  it('saves a plain email naming the service when the model fails', async () => {
    const { db, run, win, generate } = await setup();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    generate.mockRejectedValue(new Error('down'));
    await win('bk1', ['text']);
    expect(await run()).toBe(1);
    expect(String((await db.execute('SELECT body FROM later_emails')).rows[0]!.body)).toContain('Quote Follow-Up is what we would use for it.');
    warn.mockRestore();
  });
});
