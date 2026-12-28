import { createHmac } from 'node:crypto';

import type { Client } from '@libsql/client';
import type { ControlDb } from '@prepwon/db';
import { AUDIT_PERIODS, auditFindings, auditInputProblem, type AuditPage, auditPage, isServiceName, MAX_CONTACT_SERVICES } from '@prepwon/domain';
import { z } from 'zod';

import { lookStore } from '../company/look.ts';
import { readJson, sameToken } from '../followup/handlers.ts';
import { type Audit, auditFeeStore, auditStore } from './store.ts';

export type AuditAction = 'make' | 'publish';

export interface AuditHandlers {
  /** The rep's side: read (GET), change (PUT), make from the report and call, and share (POST) a booking's audit. */
  audit(request: Request, orgId: string, bookingId: string, action?: AuditAction): Promise<Response>;
  /** The owner's side, by signed link: the page as it was shared. */
  auditPublic(request: Request, orgId: string, bookingId: string): Promise<Response>;
}

export interface AuditDeps {
  control: ControlDb;
  access: (request: Request, orgId: string) => Promise<{ userId: string; method: string; role: string } | { error: Response }>;
  /** Signs the page links. */
  secret: string;
  /** The web app's address: the page lives there. */
  appUrl: string;
}

const json = (body: unknown, status = 200) => Response.json(body, { status });

/** Its own purpose, so a follow-up page's link does not open the audit. */
export const auditToken = (secret: string, orgId: string, bookingId: string) => createHmac('sha256', secret).update(`audit:${orgId}:${bookingId}`).digest('base64url');

const whole = (most: number) => z.number().int().min(0).max(most);
const counted = whole(100_000).nullable();
const people = whole(10_000_000);
const stages = { interested: people, active: people, past: people, unsorted: people };
/** Counts and service names only: no field here can hold a contact, and a name with an address or a number in it is refused. */
const contacts = z.strictObject({
  people,
  stages: z.strictObject(stages),
  services: z.array(z.strictObject({ name: z.string().refine(isServiceName, 'A service name cannot hold an email address or a phone number'), ...stages })).max(MAX_CONTACT_SERVICES),
  oldLeads: people.nullable(),
  pastQuiet: people.nullable(),
  conflicts: people.nullable(),
  loneTags: people.nullable(),
  duplicates: people.nullable(),
  emailedNoSignup: people.nullable(),
});

export const auditEdit = z.strictObject({
  phone: z.strictObject({ from: z.enum(['log', 'test']), agreed: z.boolean(), period: z.enum(AUDIT_PERIODS), total: counted, missed: counted, slow: counted }).nullable(),
  quiet: counted,
  rate: z.number().positive('The share of enquiries must be more than 0').max(1, 'The share of enquiries cannot be more than 100%').nullable(),
  sale: z.number().positive('The average sale must be more than 0').max(100_000_000).nullable(),
  contacts: contacts.nullable().default(null),
  serviceId: z.string().max(100).nullable(),
  leakId: z.string().max(100).nullable(),
  removed: z.array(z.string().max(100)).max(100),
});

/** Null for no fee. */
export const auditFeeInput = z.strictObject({
  fee: z
    .strictObject({
      amount: z.number('Give the fee as a number').positive('The fee must be more than 0').max(1_000_000),
      days: z.number('Give the days as a number').int('Give whole days').min(1, 'Give at least one day').max(365, 'Give a year or less'),
    })
    .nullable(),
});

/** The page as it would be shared now, with today's prices and fee. */
export async function auditPageNow(control: ControlDb, db: Client, orgId: string, bookingId: string, a: Audit): Promise<AuditPage> {
  const store = auditStore(db);
  const [to, services, fee, org] = await Promise.all([store.to(bookingId), store.services(), auditFeeStore(db).get(), control.getOrg(orgId)]);
  return auditPage(a.evidence, a.inputs, { from: org?.name ?? '', to, services, fee });
}

export function createAuditHandlers({ control, access, secret, appUrl }: AuditDeps): AuditHandlers {
  const pageNow = (db: Client, orgId: string, bookingId: string, a: Audit) => auditPageNow(control, db, orgId, bookingId, a);

  async function forRep(db: Client, orgId: string, bookingId: string) {
    const a = await auditStore(db).read(bookingId);
    if (!a) return { audit: null, url: null };
    const page = await pageNow(db, orgId, bookingId, a);
    return {
      audit: {
        inputs: a.inputs,
        page,
        // Everything there is to choose from, the ones taken off included.
        findings: auditFindings(a.evidence, a.inputs).findings,
        heard: { rate: a.evidence.rate, sale: a.evidence.sale },
        publishedAt: a.publishedAt,
        changed: !!a.live && JSON.stringify(a.live) !== JSON.stringify(page),
      },
      url: `${appUrl}/a/${orgId}/${bookingId}?token=${auditToken(secret, orgId, bookingId)}`,
    };
  }

  return {
    async audit(request, orgId, bookingId, action) {
      const a = await access(request, orgId);
      if ('error' in a) return a.error;
      if (!secret) return json({ error: 'unavailable', message: 'Audit pages are not set up on this server' }, 503);
      const db = await control.openOrgDb(orgId);
      const store = auditStore(db);

      if (a.method === 'GET' && !action) return json(await forRep(db, orgId, bookingId));
      if (a.method === 'POST' && action === 'make') return (await store.make(bookingId)) ? json(await forRep(db, orgId, bookingId), 201) : json({ error: 'not_found' }, 404);

      const current = await store.read(bookingId);
      if (!current) return json({ error: 'not_found' }, 404);

      if (a.method === 'PUT' && !action) {
        const parsed = auditEdit.safeParse(await readJson(request));
        const problem = parsed.success ? auditInputProblem(parsed.data) : (parsed.error.issues[0]?.message ?? 'Invalid audit');
        if (!parsed.success || problem) return json({ error: 'invalid', message: problem }, 400);
        await store.saveInputs(bookingId, parsed.data);
        return json(await forRep(db, orgId, bookingId));
      }
      if (a.method === 'POST' && action === 'publish') {
        const page = await pageNow(db, orgId, bookingId, current);
        if (!page.fix) return json({ error: 'invalid', message: 'The page ends with one first fix and its price. Set a price on a service in Playbooks first.' }, 400);
        await store.publish(bookingId, page);
        return json(await forRep(db, orgId, bookingId));
      }
      return json({ error: 'method_not_allowed' }, 405);
    },

    async auditPublic(request, orgId, bookingId) {
      const params = new URL(request.url).searchParams;
      if (!secret || !sameToken(params.get('token') ?? '', auditToken(secret, orgId, bookingId))) return json({ error: 'not_found' }, 404);
      if (!(await control.getOrg(orgId))) return json({ error: 'not_found' }, 404);
      const db = await control.openOrgDb(orgId);
      const audit = await auditStore(db).read(bookingId);
      if (!audit) return json({ error: 'not_found' }, 404);
      // Changes that are not shared yet show only to someone at the agency, who asks for them.
      const draft = (!audit.live || params.get('draft') === '1') && !('error' in (await access(request, orgId)));
      const page = draft ? await pageNow(db, orgId, bookingId, audit) : audit.live;
      return page ? json({ page, look: await lookStore(db).get() }) : json({ error: 'not_found' }, 404);
    },
  };
}
