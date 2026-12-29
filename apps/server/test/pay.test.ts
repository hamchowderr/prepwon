import { describe, expect, it } from 'vitest';

import { cents, lineItems, payLinksFromComposio, stripePayLinks } from '../src/followup/pay.ts';

const lines = [
  { serviceId: 'sv1', name: 'Missed-Call Text Back', price: 1500.5, monthly: 497, runningNote: 'Texts, billed to you', runningLimit: 40 },
  { serviceId: 'sv2', name: 'Review Requests', price: null, monthly: 99 },
  { serviceId: 'sv3', name: 'Free Audit', price: 0 },
];

describe('pay links', () => {
  it('charges each one-time price once and each monthly price every month, in cents', () => {
    expect(cents(19.99)).toBe(1999);
    expect(lineItems(lines)).toEqual([
      { quantity: 1, price_data: { currency: 'usd', unit_amount: 150050, product_data: { name: 'Missed-Call Text Back' } } },
      { quantity: 1, price_data: { currency: 'usd', unit_amount: 49700, product_data: { name: 'Missed-Call Text Back' }, recurring: { interval: 'month' } } },
      { quantity: 1, price_data: { currency: 'usd', unit_amount: 9900, product_data: { name: 'Review Requests' }, recurring: { interval: 'month' } } },
    ]);
  });

  it('charges a trial its own price once, and none of the service prices', () => {
    const trial = { price: 200, days: 14, works: 'w', after: 'a' };
    const item = { quantity: 1, price_data: { currency: 'usd', unit_amount: 20000, product_data: { name: 'Voice Agent, 14-day trial' } } };
    expect(lineItems([{ serviceId: 'v', name: 'Voice Agent', price: 3000, monthly: 600, trial }])).toEqual([item]);
    expect(lineItems([{ serviceId: 'v', name: 'Voice Agent', price: 3000, monthly: 600, trial: { ...trial, price: 0 } }])).toEqual([]);
  });

  it("makes and switches off Stripe links with Composio's Stripe tools", async () => {
    const calls: [string, Record<string, unknown>][] = [];
    const maker = stripePayLinks({
      async execute(slug, args) {
        calls.push([slug, args]);
        return { data: { id: 'plink_1', url: 'https://buy.stripe.com/abc' } };
      },
    });
    expect(await maker.create({ lines, bookingId: 'bk1' })).toEqual({ id: 'plink_1', url: 'https://buy.stripe.com/abc' });
    await maker.create({ lines: [{ ...lines[0]!, monthly: null }], bookingId: 'bk2' });
    await maker.deactivate('plink_1');
    expect(calls).toEqual([
      ['STRIPE_CREATE_PAYMENT_LINK', { line_items: lineItems(lines), metadata: { prepwon_booking: 'bk1' }, subscription_data: { metadata: { prepwon_booking: 'bk1' } } }],
      // Nothing monthly: a plain one-time link, with no subscription settings Stripe would refuse.
      ['STRIPE_CREATE_PAYMENT_LINK', { line_items: lineItems([{ ...lines[0]!, monthly: null }]), metadata: { prepwon_booking: 'bk2' } }],
      ['STRIPE_UPDATE_PAYMENT_LINK', { payment_link: 'plink_1', active: false }],
    ]);
  });

  it('asks Stripe whether a link was paid, and never reads a broken answer as unpaid', async () => {
    const asked: unknown[] = [];
    const status = (answer: Record<string, unknown>) =>
      stripePayLinks({
        async execute(slug, args) {
          asked.push([slug, args]);
          return answer;
        },
      }).status('plink_1');
    expect(await status({ data: [] })).toBe('unpaid');
    expect(asked).toEqual([['STRIPE_LIST_CHECKOUT_SESSIONS', { payment_link: 'plink_1', status: 'complete', limit: 100 }]]);
    expect(await status({ data: { object: 'list', data: [{ payment_status: 'unpaid' }, { payment_status: 'paid' }] } })).toBe('paid');
    expect(await status({ response_data: { data: [{ payment_status: 'no_payment_required' }] } })).toBe('paid');
    // A bank payment still on its way.
    expect(await status({ data: [{ payment_status: 'unpaid' }] })).toBe('processing');
    await expect(status({})).rejects.toThrow(/did not return the payments/);
  });

  it('refuses a page with nothing priced, and an answer without a link', async () => {
    const maker = stripePayLinks({ execute: async () => ({ id: 'plink_1' }) });
    await expect(maker.create({ lines: [lines[2]!], bookingId: 'bk1' })).rejects.toThrow(/No priced services/);
    await expect(maker.create({ lines, bookingId: 'bk1' })).rejects.toThrow(/did not return a pay link/);
  });

  it("uses the org's active Stripe account under <orgId>:payments, or none", async () => {
    const queries: unknown[] = [];
    const executed: unknown[] = [];
    const payLinks = payLinksFromComposio(
      {
        connectedAccounts: {
          async list(q) {
            queries.push(q);
            return { items: q.userIds[0] === 'org1:payments' ? [{ id: 'ca_1', status: 'ACTIVE' }] : [] };
          },
        },
        tools: {
          async execute(slug, body) {
            executed.push([slug, body.userId, body.connectedAccountId]);
            return { data: { id: 'plink_1', url: 'https://buy.stripe.com/abc' }, error: null, successful: true };
          },
        },
      },
      'ac_stripe',
    );
    expect(await payLinks('org2')).toBeNull();
    const maker = await payLinks('org1');
    await maker!.create({ lines, bookingId: 'bk1' });
    expect(queries).toEqual([
      { userIds: ['org2:payments'], authConfigIds: ['ac_stripe'], statuses: ['ACTIVE'] },
      { userIds: ['org1:payments'], authConfigIds: ['ac_stripe'], statuses: ['ACTIVE'] },
    ]);
    expect(executed).toEqual([['STRIPE_CREATE_PAYMENT_LINK', 'org1:payments', 'ca_1']]);
  });
});
