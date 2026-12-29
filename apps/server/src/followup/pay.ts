import { Composio } from '@composio/core';
import { lineCharge, type PriceLine } from '@prepwon/domain';
import { type ComposioTools, composioRunner, type ToolRunner } from '@prepwon/crm';

/**
 * Pay links for follow-up pages, made in the org's own Stripe account. The
 * Connections page links Stripe through a Composio Connect Link under the
 * user id `<orgId>:payments`; this finds that account and makes a Stripe
 * Payment Link with Composio's Stripe tools. The money goes to the org's
 * Stripe; Prepwon never holds it. Tool versions are pinned by the operator
 * with `COMPOSIO_TOOLKIT_VERSION_STRIPE`.
 */
export const paymentsUserId = (orgId: string) => `${orgId}:payments`;

export interface PayLinkRequest {
  lines: PriceLine[];
  /** Saved on the Stripe link so the org can match a payment to the call. */
  bookingId: string;
}

export interface PayLinkMaker {
  /** Makes a link for the priced lines; returns its id and address. */
  create(request: PayLinkRequest): Promise<{ id: string; url: string }>;
  /** Switches an older link off, so only the current price can be paid. */
  deactivate(id: string): Promise<void>;
  /** Whether the link was paid. `processing` is a bank payment on its way. Throws when Stripe does not answer. */
  status(id: string): Promise<PaidStatus>;
}

export type PaidStatus = 'paid' | 'processing' | 'unpaid';

/** The org's pay-link maker, or null when the org has no connected Stripe. */
export type PayLinksFor = (orgId: string) => Promise<PayLinkMaker | null>;

export interface ComposioPaymentAccounts {
  list(query: { userIds: string[]; authConfigIds: string[]; statuses: 'ACTIVE'[] }): Promise<{ items: { id: string; status: string }[] }>;
}

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);
function pick(data: Obj, key: string): unknown {
  for (const at of [data, data.data, data.response_data]) if (isObj(at) && key in at) return at[key];
  return undefined;
}

/** Stripe wants whole cents; prices are kept in dollars. */
export const cents = (dollars: number) => Math.round(dollars * 100);

/**
 * One line item per price, so a service with both prices gets two and one on trial gets its trial. Stripe puts
 * the one-time prices on the first invoice only and starts the monthly ones at
 * payment.
 */
export function lineItems(lines: PriceLine[]) {
  const item = (name: string, dollars: number, recurring?: { interval: 'month' }) => ({
    quantity: 1,
    price_data: { currency: 'usd', unit_amount: cents(dollars), product_data: { name: name.slice(0, 250) }, ...(recurring && { recurring }) },
  });
  return lines.flatMap((l) => {
    const { price, monthly } = lineCharge(l);
    return [...(price ? [item(l.trial ? `${l.name}, ${l.trial.days}-day trial` : l.name, price)] : []), ...(monthly ? [item(l.name, monthly, { interval: 'month' })] : [])];
  });
}

export function stripePayLinks(run: ToolRunner): PayLinkMaker {
  return {
    async create({ lines, bookingId }) {
      const items = lineItems(lines);
      if (!items.length) throw new Error('No priced services to pay for');
      const metadata = { prepwon_booking: bookingId };
      const data = await run.execute('STRIPE_CREATE_PAYMENT_LINK', {
        line_items: items,
        metadata,
        // On the subscription too, so each month's payment can be matched to the call.
        ...(lines.some((l) => lineCharge(l).monthly) && { subscription_data: { metadata } }),
      });
      const id = pick(data, 'id');
      const url = pick(data, 'url');
      if (typeof id !== 'string' || typeof url !== 'string' || !url.startsWith('https://')) throw new Error('Stripe did not return a pay link');
      return { id, url };
    },
    async deactivate(id) {
      await run.execute('STRIPE_UPDATE_PAYMENT_LINK', { payment_link: id, active: false });
    },
    async status(id) {
      const data = await run.execute('STRIPE_LIST_CHECKOUT_SESSIONS', { payment_link: id, status: 'complete', limit: 100 });
      const sessions = [data, data.data, data.response_data].flatMap((at) => (isObj(at) && Array.isArray(at.data) ? [at.data] : []))[0];
      // An answer without a list is not a "no": the rep would be told a paid client has not paid.
      if (!sessions) throw new Error('Stripe did not return the payments');
      if (!sessions.length) return 'unpaid';
      return sessions.some((s) => isObj(s) && (s.payment_status === 'paid' || s.payment_status === 'no_payment_required')) ? 'paid' : 'processing';
    },
  };
}

export function payLinksFromComposio(composio: { connectedAccounts: ComposioPaymentAccounts; tools: ComposioTools }, authConfigId: string): PayLinksFor {
  return async (orgId) => {
    const userId = paymentsUserId(orgId);
    const { items } = await composio.connectedAccounts.list({ userIds: [userId], authConfigIds: [authConfigId], statuses: ['ACTIVE'] });
    const account = items.find((a) => a.status === 'ACTIVE');
    return account ? stripePayLinks(composioRunner(composio.tools, userId, account.id)) : null;
  };
}

/** From COMPOSIO_API_KEY and COMPOSIO_AUTH_CONFIG_STRIPE; null when either is missing. */
export function payLinksFromEnv(env: NodeJS.ProcessEnv): PayLinksFor | null {
  const apiKey = env.COMPOSIO_API_KEY?.trim();
  const authConfigId = env.COMPOSIO_AUTH_CONFIG_STRIPE?.trim();
  if (!apiKey || !authConfigId) return null;
  const composio = new Composio({ apiKey, allowTracking: false });
  return payLinksFromComposio(composio as unknown as { connectedAccounts: ComposioPaymentAccounts; tools: ComposioTools }, authConfigId);
}
