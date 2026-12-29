import { join } from 'node:path';

import { newCall } from '@prepwon/domain';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { PaidStatus, PayLinkMaker } from '../src/followup/pay.ts';
import { followUpStore, pageFilesFromEnv } from '../src/followup/store.ts';
import { runDailyChecks } from '../src/notices/daily.ts';
import { noticeStore } from '../src/notices/store.ts';
import { unpaidDeals } from '../src/notices/unpaid.ts';
import { tempDir, testServer } from './helpers.ts';

const NOW = new Date('2026-12-28T16:00:00Z');
const daysAgo = (days: number) => new Date(NOW.getTime() - days * 86_400_000).toISOString();

async function setup(status: PayLinkMaker['status'] = async () => 'unpaid') {
  const { control } = await testServer();
  const org = await control.createOrg({ name: 'Acme Automation' });
  const db = await control.openOrgDb(org.id);
  const files = pageFilesFromEnv({}, join(tempDir(), 'pages'));
  const ask = vi.fn(status);
  const maker: PayLinkMaker = { create: async () => ({ id: 'plink_1', url: 'https://buy.stripe.test/a' }), deactivate: async () => undefined, status: ask };
  const connection = vi.fn(async (): Promise<PayLinkMaker | null> => maker);
  const pages = followUpStore(db, files, org.id);
  const run = (now = NOW) => runDailyChecks({ control, notify: noticeStore(control).add, checks: [unpaidDeals({ files, payLinks: connection })], now: () => now });
  /** A booking whose page was accepted that many days ago; null leaves it open. */
  const page = async (id: string, days: number | null, pay: 'stripe' | 'rep' | null, more: { offered?: boolean } = {}) => {
    await db.execute({ sql: "INSERT INTO bookings (id, created_at, payload, starts_at) VALUES (?, 'x', ?, '2026-12-10T15:00:00Z')", args: [id, JSON.stringify({ prospectName: 'Dana Ortiz' })] });
    await pages.save(id, { version: 1, headline: 'Every call answered', intro: '', sections: [], lines: [], total: null, from: 'Acme Automation', to: { name: 'Dana Ortiz', company: 'Ridge Roofing Co' }, ...(more.offered && { offered: [] }) });
    await pages.publish(id);
    if (pay) await pages.setPay(id, { url: 'https://pay.example.com/a', source: pay, linkId: pay === 'stripe' ? `plink_${id}` : null, amount: null, monthly: null });
    if (days !== null) {
      await pages.accept(id, 'Dana Ortiz');
      await db.execute({ sql: 'UPDATE follow_ups SET accepted_at = ? WHERE booking_id = ?', args: [daysAgo(days), id] });
    }
  };
  const texts = async () => (await db.execute("SELECT text FROM notices WHERE kind = 'unpaid' ORDER BY created_at")).rows.map((r) => String(r.text));
  return { db, run, page, pages, texts, ask, connection };
}

afterEach(() => vi.restoreAllMocks());

describe('accepted but not paid', () => {
  it('gives one notice after three days, with the problem and the numbers from the call', async () => {
    const { db, run, page, texts, ask } = await setup();
    await page('bk1', 2.5, 'stripe');
    const call = { ...newCall(), problem: { quote: 'Nobody calls those people back.', at: 40 }, said: { sale: { value: 9000, quote: 'about nine grand', at: 50 }, conv: { value: 0.25, quote: 'one in four', at: 60 } } };
    await db.execute("INSERT INTO calls (id, booking_id, status, created_at) VALUES ('c1', 'bk1', 'scheduled', 'x')");
    await db.execute({ sql: "INSERT INTO live_calls (id, source, state, created_at, updated_at) VALUES ('c1', 'booking', ?, 'x', 'x')", args: [JSON.stringify(call)] });
    expect(await run()).toBe(0);
    expect(await run(new Date(NOW.getTime() + 86_400_000))).toBe(1);
    expect(await run(new Date(NOW.getTime() + 2 * 86_400_000))).toBe(0);
    expect(ask).toHaveBeenCalledWith('plink_bk1');
    const [text] = await texts();
    expect(text).toMatch(/^Dana Ortiz accepted your plan on Dec 25 and has not paid yet\. Call them and ask what is in the way\. The problem they told you: Nobody calls those people back\. Their numbers: /);
    expect(text).toContain('25%');
    expect(text).toContain('$9,000');
  });

  it('gives none once Stripe says it was paid, and keeps when', async () => {
    const { run, page, pages, ask } = await setup(async () => 'paid');
    await page('bk1', 4, 'stripe');
    expect(await run()).toBe(0);
    expect((await pages.read('bk1'))!.paidAt).toBe(NOW.toISOString());
    await run();
    expect(ask).toHaveBeenCalledTimes(1);
  });

  it('waits while a bank payment is on its way', async () => {
    const { run, page, pages } = await setup(async () => 'processing');
    await page('bk1', 4, 'stripe');
    expect(await run()).toBe(0);
    expect((await pages.read('bk1'))!.paidAt).toBeNull();
  });

  it("trusts the rep about their own link, without asking Stripe", async () => {
    const { run, page, pages, ask } = await setup();
    await page('paid', 4, 'rep');
    await pages.setPaid('paid', true);
    await page('unpaid', 4, 'rep');
    expect(await run()).toBe(1);
    expect(ask).not.toHaveBeenCalled();
  });

  it('says nothing without a pay link the client can use, an accept, or a deal still on', async () => {
    const { db, run, page } = await setup();
    await page('none', 4, null);
    await page('part', 4, 'rep', { offered: true });
    await page('open', null, 'rep');
    await page('lost', 4, 'rep');
    await db.execute("UPDATE deals SET stage = 'lost' WHERE booking_id = 'lost'");
    await page('hidden', 4, 'rep');
    await db.execute("UPDATE bookings SET hidden = 'removed' WHERE id = 'hidden'");
    await page('old', 61, 'rep');
    expect(await run()).toBe(0);
  });

  it('says nothing when Stripe cannot be reached, asks again the next day, and still tells about the others', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const answers: (() => PaidStatus)[] = [
      () => {
        throw new Error('Composio STRIPE_LIST_CHECKOUT_SESSIONS failed');
      },
      () => 'unpaid',
    ];
    const { run, page } = await setup(async () => answers.shift()!());
    await page('bk1', 5, 'stripe');
    await page('own', 4, 'rep');
    expect(await run()).toBe(1);
    expect(logged).toHaveBeenCalledTimes(1);
    expect(await run(new Date(NOW.getTime() + 86_400_000))).toBe(1);
  });

  it('says nothing about a Stripe link once Stripe is disconnected', async () => {
    const { run, page, connection } = await setup();
    connection.mockResolvedValue(null);
    await page('bk1', 4, 'stripe');
    expect(await run()).toBe(0);
  });
});
