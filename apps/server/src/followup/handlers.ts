import { timingSafeEqual } from 'node:crypto';

import type { Agent } from '@mastra/core/agent';
import type { ControlDb } from '@prepwon/db';
import { BLOCK_KEYS, blockSources, chargeOf, type FollowUpPage, forProspect, agreedPage, payUrlOn, type PricedService, type PriceLine, priceLines, type SecondOption, servicesOn, SECTION_HEADINGS, SECTION_KINDS, withDemosOf, withoutAmounts } from '@prepwon/domain';
import { z } from 'zod';

import { lookStore } from '../company/look.ts';
import type { Notify } from '../notices/store.ts';
import { draftFollowUp } from './draft.ts';
import type { PayLinksFor } from './pay.ts';
import { type FollowUp, type FollowUpStore, followUpStore, type PageFiles, type Pay, prospectOf } from './store.ts';
import { followUpToken, pageLink, writeFollowUpEmail } from './write-email.ts';

export type FollowUpAction = 'draft' | 'publish' | 'email' | 'paid' | 'unpaid';

export interface FollowUpHandlers {
  /** The rep's side: read (GET), edit (PUT), draft and publish (POST) a booking's follow-up page. */
  followUp(request: Request, orgId: string, bookingId: string, action?: FollowUpAction): Promise<Response>;
  /** The prospect's side, by signed link: read the page (records an open) or accept it. */
  followUpPublic(request: Request, orgId: string, bookingId: string, accept: boolean): Promise<Response>;
}

type Access = (request: Request, orgId: string) => Promise<{ userId: string; method: string; role: string } | { error: Response }>;

export interface FollowUpDeps {
  control: ControlDb;
  access: Access;
  files?: PageFiles;
  agent: Pick<Agent, 'generate'>;
  /** Writes the follow-up email. */
  emailAgent: Pick<Agent, 'generate'>;
  /** Signs the page links. */
  secret: string;
  /** The web app's address: the page lives there. */
  appUrl: string;
  /** Makes pay links in the org's own Stripe; absent when the server has no Stripe connection set up. */
  payLinks?: PayLinksFor | null;
  /** Tells the rep about the prospect's first open and their accept. */
  notify?: Notify;
}

/** Whether the org's Stripe can make pay links: off on this server, not connected, or connected. */
export type StripeState = 'unavailable' | 'not-connected' | 'connected';

const json = (body: unknown, status = 200) => Response.json(body, { status });

export function sameToken(given: string, expected: string): boolean {
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(new Uint8Array(a), new Uint8Array(b));
}

const body = (max: number) => z.string().trim().max(max);

const payLink = z
  .string()
  .trim()
  .max(500)
  .refine((u) => u === '' || (URL.canParse(u) && u.startsWith('https://')), 'The pay link must start with https://');
const optionName = z.string().trim().min(1, 'Name both ways to start').max(40);

/** A rep's edit: the words and the chosen services. Prices are always the org's own. */
export const followUpEdit = z.strictObject({
  headline: body(140).min(1),
  intro: body(600),
  sections: z.array(z.strictObject({ kind: z.enum(SECTION_KINDS), body: body(1200) })).max(SECTION_KINDS.length),
  serviceIds: z.array(z.string()).max(8),
  /** The ones offered as their trial. Left out, each stays as it is. */
  trialIds: z.array(z.string()).max(8).optional(),
  /** A second way to start, or null for none. Left out, it stays as it is. */
  second: z
    .strictObject({ names: z.tuple([optionName, optionName]), serviceIds: z.array(z.string()).min(1, 'Pick at least one service for the second way to start').max(8), trialIds: z.array(z.string()).max(8), payUrl: payLink })
    .nullable()
    .optional(),
  /** A pay link the rep pastes; an empty string removes it. Left out, the link stays as it is. */
  payUrl: payLink.optional(),
  /** Parts of the page the prospect does not get. Left out, it stays as it is. */
  hidden: z.array(z.enum(BLOCK_KEYS)).optional(),
  /** Shows the published example from their industry. */
  addExample: z.boolean().optional(),
  /** The email as the rep changed it. Left out, it stays as it is. */
  email: z.strictObject({ subject: body(120), body: body(4000) }).optional(),
});

export const acceptInput = z.strictObject({
  name: z.string().trim().min(1).max(120),
  /** The services they kept switched on; left out, all of them. */
  serviceIds: z.array(z.string()).max(8).optional(),
  /** Which way to start, on a page with two. */
  option: z.enum(['first', 'second']).optional(),
});

const trials = (lines: PriceLine[]) => lines.flatMap((l) => (l.trial ? [l.serviceId] : []));

const optionOf = ({ names, serviceIds, trialIds, payUrl }: NonNullable<z.infer<typeof followUpEdit>['second']>, services: PricedService[], fixes: Record<string, string>): SecondOption | undefined => {
  const priced = priceLines(serviceIds, services, { fixes, trialIds });
  return priced.lines.length ? { names, ...priced, ...(payUrl && { payUrl }) } : undefined;
};

/** The page as the prospect gets it: no hidden parts, and nothing on where a part came from. */
const publicPage = ({ hidden, blocks, second, addExample: _rep, ...page }: FollowUpPage) => {
  const { payUrl: _own, ...option } = second ?? {};
  return { ...page, ...(second && { second: option }), ...(blocks && { blocks: forProspect(withDemosOf(blocks, servicesOn({ lines: page.lines, second })), hidden) }) };
};

const payUrlFor = (f: FollowUp | null) => (f ? payUrlOn(f.pay, f.page) : null);

/** Whether a Stripe link charges exactly what the page asks for. */
const charges = (pay: Pay, page: FollowUpPage) => pay.amount === chargeOf(page).once && (pay.monthly ?? 0) === chargeOf(page).monthly;

/** The pay link as the prospect gets it, with what it charges when Prepwon made it. */
const payFor = (f: FollowUp | null) => ({
  payUrl: payUrlFor(f),
  charge: payUrlFor(f) && f?.pay?.source === 'stripe' && f.pay.amount !== null ? { once: f.pay.amount, monthly: f.pay.monthly ?? 0 } : null,
});

export async function readJson(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    return undefined;
  }
}

export function createFollowUpHandlers({ control, access, files, agent, emailAgent, secret, appUrl, payLinks, notify }: FollowUpDeps): FollowUpHandlers {
  const link = (orgId: string, bookingId: string) => pageLink({ secret, appUrl }, orgId, bookingId);

  /** The org's Stripe link maker; a Composio failure reads as not connected rather than failing the request. */
  async function stripeFor(orgId: string) {
    if (!payLinks) return { state: 'unavailable' as StripeState, maker: null };
    try {
      const maker = await payLinks(orgId);
      return { state: (maker ? 'connected' : 'not-connected') as StripeState, maker };
    } catch (error) {
      console.error(`[FOLLOW-UP] Stripe lookup failed for ${orgId}: ${error instanceof Error ? error.message : String(error)}`);
      return { state: 'not-connected' as StripeState, maker: null };
    }
  }

  async function forRep(orgId: string, f: FollowUp | null, payError?: string) {
    const { state } = await stripeFor(orgId);
    // Once accepted, the page keeps the example it had, so there is none to add.
    const example = f && files && f.page.blocks && !f.acceptedAt ? await followUpStore(await control.openOrgDb(orgId), files, orgId).exampleOf(f.bookingId) : null;
    return { followUp: f, url: f ? link(orgId, f.bookingId) : null, stripe: state, sources: f?.page.blocks ? blockSources(withDemosOf(f.page.blocks, servicesOn(f.page))) : [], example, ...(payError ? { payError } : {}) };
  }

  /**
   * Keeps a Stripe pay link in step with the page's prices: made when Stripe
   * is connected and the page has priced services, remade when either total or
   * the services change (the old link is switched off), removed when nothing
   * is priced. With two ways to start it waits for the prospect's pick.
   * A rep's own link is left alone. Returns a message when Stripe
   * failed; the page still publishes.
   */
  async function syncPay(orgId: string, store: FollowUpStore, f: FollowUp): Promise<string | undefined> {
    if (f.pay?.source === 'rep') return undefined;
    const { maker } = await stripeFor(orgId);
    if (!maker) return undefined;
    const { once, monthly } = f.page.second ? { once: 0, monthly: 0 } : chargeOf(f.page);
    const current = f.pay?.source === 'stripe' ? f.pay : null;
    if (current && once + monthly > 0 && charges(current, f.page)) return undefined;
    try {
      const made = once + monthly > 0 ? await maker.create({ lines: f.page.lines, bookingId: f.bookingId }) : null;
      await store.setPay(f.bookingId, made ? { url: made.url, source: 'stripe', linkId: made.id, amount: once, monthly: monthly || null } : null);
      if (current?.linkId) await maker.deactivate(current.linkId).catch(() => undefined);
      return undefined;
    } catch (error) {
      console.error(`[FOLLOW-UP] pay link failed for ${f.bookingId}: ${error instanceof Error ? error.message : String(error)}`);
      return "Stripe didn't make a pay link just now. Try again, or paste a link of your own.";
    }
  }

  /**
   * Tells the call's rep, or everyone when no one calendar holds the call,
   * without making the prospect wait. The name is the booking's, never what
   * the visitor typed.
   */
  function tell(orgId: string, store: FollowUpStore, f: FollowUp, kind: 'page_opened' | 'page_accepted') {
    if (!notify) return;
    const who = prospectOf(f.page);
    const text = kind === 'page_opened' ? `${who} opened the page you sent.` : `${who} accepted your plan${f.page.picked ? `: ${f.page.picked}` : ''}.`;
    void store
      .rep(f.bookingId)
      .then((userId) => notify(orgId, { userId, kind, text, link: `/app/report/${f.bookingId}` }))
      .catch((error: unknown) => console.error(`[FOLLOW-UP] notice failed for ${f.bookingId}: ${error instanceof Error ? error.message : String(error)}`));
  }

  return {
    async followUp(request, orgId, bookingId, action) {
      const a = await access(request, orgId);
      if ('error' in a) return a.error;
      if (!files || !secret) return json({ error: 'unavailable', message: 'Follow-up pages are not set up on this server' }, 503);
      const store = followUpStore(await control.openOrgDb(orgId), files, orgId);

      if (a.method === 'GET' && !action) return json(await forRep(orgId, await store.read(bookingId)));

      if (a.method === 'POST' && action === 'draft') {
        const input = await store.input(bookingId);
        if (!input) return json({ error: 'not_found' }, 404);
        input.company.name = (await control.getOrg(orgId))?.name ?? '';
        let page: FollowUpPage;
        try {
          page = await draftFollowUp(agent, input);
        } catch (error) {
          console.error(`[FOLLOW-UP] draft failed for ${bookingId}: ${error instanceof Error ? error.message : String(error)}`);
          return json({ error: 'draft_failed', message: 'The page could not be written. Try again.' }, 502);
        }
        await store.save(bookingId, page);
        // The page is worth having without its email, which the rep can still ask for.
        await writeFollowUpEmail({ control, emailAgent, secret, appUrl }, store, orgId, bookingId, a.userId).catch((error: unknown) => {
          console.error(`[FOLLOW-UP] email draft failed for ${bookingId}: ${error instanceof Error ? error.message : String(error)}`);
        });
        return json(await forRep(orgId, await store.read(bookingId)), 201);
      }

      const current = await store.read(bookingId);
      if (!current) return json({ error: 'not_found' }, 404);

      if (a.method === 'PUT' && !action) {
        const parsed = followUpEdit.safeParse(await readJson(request));
        if (!parsed.success) return json({ error: 'invalid', message: parsed.error.issues[0]?.message ?? 'Invalid page' }, 400);
        if (parsed.data.second && !parsed.data.serviceIds.length) return json({ error: 'invalid', message: 'Pick at least one service for the first way to start' }, 400);
        const input = await store.input(bookingId);
        const fixes = Object.fromEntries([...(current.page.offered ?? current.page.lines), ...(current.page.second?.lines ?? [])].flatMap((l) => (l.fixes ? [[l.serviceId, l.fixes]] : [])));
        const { lines, total, monthly } = priceLines(parsed.data.serviceIds, input?.services ?? [], { fixes, trialIds: parsed.data.trialIds ?? trials(current.page.lines) });
        const wanted = parsed.data.second;
        // Once they have accepted there is nothing left to pick; pages from before parts show one list of prices.
        const second = wanted === undefined ? current.page.second : wanted && !current.acceptedAt && current.page.blocks ? optionOf(wanted, input?.services ?? [], fixes) : undefined;
        const page: FollowUpPage = {
          ...current.page,
          second,
          addExample: parsed.data.addExample ?? current.page.addExample,
          headline: withoutAmounts(parsed.data.headline) || current.page.headline,
          intro: withoutAmounts(parsed.data.intro),
          sections: parsed.data.sections
            .map((s) => ({ kind: s.kind, heading: SECTION_HEADINGS[s.kind], body: withoutAmounts(s.body) }))
            .filter((s) => s.body),
          lines,
          total,
          monthly,
          ...(parsed.data.hidden && { hidden: parsed.data.hidden }),
        };
        await store.save(bookingId, page);
        if (parsed.data.email && current.email) await store.saveEmail(bookingId, parsed.data.email);
        const named = (page: Pick<FollowUpPage, 'lines'>) => page.lines.map((l) => `${l.serviceId} ${l.trial?.days ?? ''}`).join();
        const sameServices = named({ lines }) === named(current.page);
        const payUrl = parsed.data.payUrl;
        if (payUrl !== undefined && payUrl !== (current.pay?.source === 'rep' ? current.pay.url : '')) {
          // The rep's own link replaces a Stripe one, and removing it lets Stripe make one again.
          await store.setPay(bookingId, payUrl ? { url: payUrl, source: 'rep', linkId: null, amount: null, monthly: null } : null);
          const old = current.pay?.source === 'stripe' ? current.pay.linkId : null;
          if (old) await (await stripeFor(orgId)).maker?.deactivate(old).catch(() => undefined);
        } else if (!sameServices && current.pay?.source === 'stripe') {
          // Same total, other services: the link names the old ones, so it is remade.
          await store.setPay(bookingId, { ...current.pay, amount: null });
        }
        let after = (await store.read(bookingId))!;
        const payError = after.status === 'published' ? await syncPay(orgId, store, after) : undefined;
        if (payError === undefined) after = (await store.read(bookingId))!;
        return json(await forRep(orgId, after, payError));
      }

      if (a.method === 'POST' && action === 'email') {
        try {
          await writeFollowUpEmail({ control, emailAgent, secret, appUrl }, store, orgId, bookingId, a.userId);
        } catch (error) {
          console.error(`[FOLLOW-UP] email draft failed for ${bookingId}: ${error instanceof Error ? error.message : String(error)}`);
          return json({ error: 'draft_failed', message: 'The email could not be written. Try again.' }, 502);
        }
        return json(await forRep(orgId, await store.read(bookingId)), 201);
      }

      if (a.method === 'POST' && action === 'publish') {
        await store.publish(bookingId);
        const payError = await syncPay(orgId, store, (await store.read(bookingId))!);
        return json(await forRep(orgId, await store.read(bookingId), payError));
      }

      if (a.method === 'POST' && (action === 'paid' || action === 'unpaid')) {
        if (!current.acceptedAt || !payUrlFor(current)) return json({ error: 'not_accepted', message: 'Only an accepted page with a pay link can be marked as paid' }, 409);
        await store.setPaid(bookingId, action === 'paid');
        return json(await forRep(orgId, await store.read(bookingId)));
      }
      return json({ error: 'method_not_allowed' }, 405);
    },

    async followUpPublic(request, orgId, bookingId, accept) {
      const params = new URL(request.url).searchParams;
      const token = params.get('token') ?? '';
      if (!secret || !files || !sameToken(token, followUpToken(secret, orgId, bookingId))) return json({ error: 'not_found' }, 404);
      if (!(await control.getOrg(orgId))) return json({ error: 'not_found' }, 404);
      const db = await control.openOrgDb(orgId);
      const store = followUpStore(db, files, orgId);
      const f = await store.read(bookingId);
      if (!f) return json({ error: 'not_found' }, 404);
      // Before the rep makes it live, only someone at the agency can look at it.
      if (f.status !== 'published' && (accept || 'error' in (await access(request, orgId)))) return json({ error: 'not_found' }, 404);

      if (!accept) {
        if (request.method.toUpperCase() !== 'GET') return json({ error: 'method_not_allowed' }, 405);
        // A chat app fetching the link's preview, or someone at the agency checking the page, is not the prospect.
        const prospect = params.get('preview') !== '1' && 'error' in (await access(request, orgId));
        if (prospect && (await store.opened(bookingId))) tell(orgId, store, f, 'page_opened');
        return json({ page: publicPage(f.page), look: await lookStore(db).get(), acceptedAt: f.acceptedAt, acceptedName: f.acceptedName, ...payFor(f) });
      }
      if (request.method.toUpperCase() !== 'POST') return json({ error: 'method_not_allowed' }, 405);
      const parsed = acceptInput.safeParse(await readJson(request));
      if (!parsed.success) return json({ error: 'invalid', message: 'Type your name to accept' }, 400);
      const { name, ...choice } = parsed.data;
      if (!f.acceptedAt && !agreedPage(f.page, choice))
        return json({ error: 'invalid', message: f.page.second ? 'Pick one of the two ways to start' : 'Keep at least one part of the plan to accept it' }, 400);
      if (await store.accept(bookingId, name, choice)) {
        if (f.page.second) {
          // The rep pastes a link for each way to start; where there is none, Stripe makes it now.
          if (choice.option === 'second') await store.setPay(bookingId, f.page.second.payUrl ? { url: f.page.second.payUrl, source: 'rep', linkId: null, amount: null, monthly: null } : null);
          await syncPay(orgId, store, (await store.read(bookingId))!);
        }
        const kept = (await store.read(bookingId))!;
        tell(orgId, store, kept, 'page_accepted');
        // The Stripe link charges for what they chose. When it cannot be remade, no link is better than a wrong one.
        if (kept.pay?.source === 'stripe' && (kept.page.offered || !charges(kept.pay, kept.page))) {
          await syncPay(orgId, store, { ...kept, pay: { ...kept.pay, amount: null } });
          const pay = (await store.read(bookingId))?.pay;
          if (pay && !charges(pay, kept.page)) await store.setPay(bookingId, null);
        }
      }
      const after = await store.read(bookingId);
      return json({ acceptedAt: after?.acceptedAt ?? null, acceptedName: after?.acceptedName ?? null, ...payFor(after) });
    },
  };
}
