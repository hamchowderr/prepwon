import { Composio } from '@composio/core';
import { type ComposioTools, composioRunner, type ToolRunner } from '@prepwon/crm';
import type { ControlDb } from '@prepwon/db';
import { APPOINTMENT_READERS, type PolledTool, type ToolDelivery } from '@prepwon/domain';

import type { Client } from '@libsql/client';

import { type Applied, deliveryIntake, type Intake } from './intake.ts';

/**
 * Booking tools read through the company's connected account (Zoho Bookings,
 * Acuity, HubSpot Meetings), for tools with no webhook a company can set up itself.
 * Zoho and Acuity are linked on the Connections page under the Composio user id
 * `<orgId>:scheduling`; HubSpot Meetings reuses the company's HubSpot CRM
 * connection (`<orgId>:crm`). A timed check lists the account's appointments and
 * runs each through the same intake as a webhook delivery, keyed by the tool's
 * booking id, so a repeat changes nothing, a new start time is a move and a
 * cancelled appointment cancels the booking.
 */
export const schedulingUserId = (orgId: string) => `${orgId}:scheduling`;
const crmUserId = (orgId: string) => `${orgId}:crm`;
/** The Composio user id each tool's account is connected under. */
const USER_ID: Record<PolledTool, (orgId: string) => string> = { zoho: schedulingUserId, acuity: schedulingUserId, hubspot: crmUserId };

/** How far back and ahead each check reads. Back covers a cancel just after the start. */
export const WINDOW = { backMs: 24 * 3600_000, aheadMs: 60 * 24 * 3600_000 };
/** At most this many pages per account and check. */
const MAX_PAGES = 10;

export interface SchedulingAccount {
  tool: PolledTool;
  run: ToolRunner;
}

/** The org's connected scheduling accounts. */
export type SchedulingFor = (orgId: string) => Promise<SchedulingAccount[]>;

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);
function pick(data: Obj, key: string): unknown {
  for (const at of [data, data.data, data.response_data]) if (isObj(at) && key in at) return at[key];
  return undefined;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** A time as Zoho's `dd-MMM-yyyy HH:mm:ss`, in UTC. */
export function zohoTime(at: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(at.getUTCDate())}-${MONTHS[at.getUTCMonth()]}-${at.getUTCFullYear()} ${p(at.getUTCHours())}:${p(at.getUTCMinutes())}:${p(at.getUTCSeconds())}`;
}

/** Every Zoho appointment in the window, cancelled ones included, page by page. */
export async function listZohoAppointments(run: ToolRunner, now: Date): Promise<unknown[]> {
  const base = {
    from_time: zohoTime(new Date(now.getTime() - WINDOW.backMs)),
    to_time: zohoTime(new Date(now.getTime() + WINDOW.aheadMs)),
    per_page: 30,
    need_customer_more_info: true,
  };
  const all: unknown[] = [];
  let cursor: string | null = null;
  for (let page = 0; page < MAX_PAGES; page++) {
    const data = await run.execute('ZOHO_BOOKINGS_LIST_APPOINTMENTS', cursor ? { ...base, next_cursor: cursor } : base);
    const items = pick(data, 'items');
    if (Array.isArray(items)) all.push(...items);
    const next = pick(data, 'next_cursor');
    if (pick(data, 'has_more') !== true || typeof next !== 'string' || !next) break;
    cursor = next;
  }
  return all;
}

const MEETING_PROPS = ['hs_meeting_title', 'hs_meeting_start_time', 'hs_meeting_outcome', 'hs_meeting_external_url', 'hs_meeting_location', 'hs_meeting_source', 'hs_timestamp'];
const CONTACT_PROPS = ['email', 'firstname', 'lastname', 'website'];

/** The first contact id a HubSpot record lists under `associations.contacts`. */
function firstContactId(data: Obj): string | null {
  const associations = pick(data, 'associations');
  const results = isObj(associations) && isObj(associations.contacts) ? associations.contacts.results : undefined;
  const first = Array.isArray(results) ? results.find(isObj) : undefined;
  return first && (typeof first.id === 'string' || typeof first.id === 'number') ? String(first.id) : null;
}

/**
 * Every meeting booked through a HubSpot Meetings link (source MEETINGS_PUBLIC)
 * that starts in the window, each with its contact. Meetings HubSpot logs from a
 * calendar are left to the calendar connection.
 */
export async function listHubspotMeetings(run: ToolRunner, now: Date): Promise<unknown[]> {
  const filters = [
    {
      propertyName: 'hs_meeting_start_time',
      operator: 'BETWEEN',
      value: String(now.getTime() - WINDOW.backMs),
      highValue: String(now.getTime() + WINDOW.aheadMs),
    },
    { propertyName: 'hs_meeting_source', operator: 'EQ', value: 'MEETINGS_PUBLIC' },
  ];
  const meetings: Obj[] = [];
  let after: string | null = null;
  for (let page = 0; page < MAX_PAGES; page++) {
    const base = { objectType: 'meetings', filterGroups: [{ filters }], properties: MEETING_PROPS, limit: 100 };
    const data = await run.execute('HUBSPOT_SEARCH_CRM_OBJECTS_BY_CRITERIA', after ? { ...base, after } : base);
    const results = pick(data, 'results');
    if (Array.isArray(results)) meetings.push(...results.filter(isObj));
    const paging = pick(data, 'paging');
    const next = isObj(paging) && isObj(paging.next) ? paging.next.after : undefined;
    if (typeof next !== 'string' || !next) break;
    after = next;
  }
  const contactOf = new Map<string, string>();
  for (const m of meetings) {
    const read = await run.execute('HUBSPOT_READ_CRM_OBJECT_BY_ID', { objectType: 'meetings', objectId: String(m.id), associations: ['contacts'] });
    const id = firstContactId(read);
    if (id) contactOf.set(String(m.id), id);
  }
  const contacts = new Map<string, unknown>();
  const ids = [...new Set(contactOf.values())];
  for (let i = 0; i < ids.length; i += 100) {
    const data = await run.execute('HUBSPOT_READ_BATCH_OF_CRM_OBJECTS_BY_ID_OR_PROPERTY_VALUES', {
      objectType: 'contacts',
      inputs: ids.slice(i, i + 100).map((id) => ({ id })),
      properties: CONTACT_PROPS,
      propertiesWithHistory: [],
    });
    const results = pick(data, 'results');
    if (Array.isArray(results)) for (const c of results.filter(isObj)) contacts.set(String(c.id), c);
  }
  return meetings.map((meeting) => ({ meeting, contact: contacts.get(contactOf.get(String(meeting.id)) ?? '') ?? null }));
}

/** A date as Acuity's `YYYY-MM-DD`, in UTC. */
const acuityDate = (at: Date) => at.toISOString().slice(0, 10);

/**
 * Acuity's booked and cancelled appointments in the window, each marked with
 * the list it came from (Acuity lists them apart and its rows carry no status).
 * Acuity has no paging; one call returns up to `max_results`.
 */
export async function listAcuityAppointments(run: ToolRunner, now: Date): Promise<unknown[]> {
  const base = {
    min_date: acuityDate(new Date(now.getTime() - WINDOW.backMs)),
    max_date: acuityDate(new Date(now.getTime() + WINDOW.aheadMs)),
    max_results: 1000,
  };
  const rows: unknown[] = [];
  for (const canceled of [false, true]) {
    const data = await run.execute('ACUITY_SCHEDULING_LIST_APPOINTMENTS', canceled ? { ...base, canceled: true } : base);
    const list = pick(data, 'appointments') ?? (Array.isArray(data) ? data : undefined);
    if (Array.isArray(list)) rows.push(...list.map((appointment) => ({ appointment, canceled })));
  }
  return rows;
}

const LISTERS: Record<PolledTool, (run: ToolRunner, now: Date) => Promise<unknown[]>> = {
  zoho: listZohoAppointments,
  hubspot: listHubspotMeetings,
  acuity: listAcuityAppointments,
};

/** The intakes one account's appointments ask for. Rows a reader cannot use are left out. */
export async function readAccount(account: SchedulingAccount, now: Date): Promise<Intake[]> {
  const rows = await LISTERS[account.tool](account.run, now);
  const read = APPOINTMENT_READERS[account.tool];
  return rows
    .map((row) => read(row))
    .filter((d): d is ToolDelivery => !!d)
    .map((d) => deliveryIntake(d))
    // Incomplete rows (a personal email and no website) cannot become a booking: skipped, not stored.
    .filter((i) => i.event !== 'ignored' && i.event !== 'incomplete');
}

export interface SchedulingSyncDeps {
  control: Pick<ControlDb, 'listOrgs' | 'openOrgDb'>;
  accountsFor: SchedulingFor;
  /** Stores one intake for an org and starts its workflow (the server's own apply). */
  apply: (db: Client, orgId: string, intake: Intake) => Promise<Applied>;
  now?: () => Date;
}

/** Reads every org's connected scheduling accounts once. One org's failure does not stop the others. */
export async function syncScheduling({ control, accountsFor, apply, now = () => new Date() }: SchedulingSyncDeps): Promise<{ orgs: number; applied: number; failed: number }> {
  let orgs = 0;
  let applied = 0;
  let failed = 0;
  for (const org of await control.listOrgs()) {
    try {
      const accounts = await accountsFor(org.id);
      if (!accounts.length) continue;
      orgs++;
      const db = await control.openOrgDb(org.id);
      for (const account of accounts) {
        for (const intake of await readAccount(account, now())) {
          const result = await apply(db, org.id, intake);
          if (result.status !== 'repeated' && result.status !== 'ignored') applied++;
        }
      }
    } catch (error) {
      failed++;
      // The tool's error can quote a prospect's details: the org id and message only.
      console.error(`[SCHEDULING] ${org.id}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  return { orgs, applied, failed };
}

/** Runs the check now and then every `everyMs`; a check still running is not started twice. */
export function startSchedulingSync(deps: SchedulingSyncDeps, everyMs: number): () => void {
  let running = false;
  const tick = () => {
    if (running) return;
    running = true;
    syncScheduling(deps)
      .catch((error: unknown) => console.error(`[SCHEDULING] check failed: ${error instanceof Error ? error.message : String(error)}`))
      .finally(() => {
        running = false;
      });
  };
  tick();
  const timer = setInterval(tick, everyMs);
  timer.unref?.();
  return () => clearInterval(timer);
}

interface ComposioSchedulingAccounts {
  list(query: { userIds: string[]; authConfigIds: string[]; statuses: 'ACTIVE'[] }): Promise<{ items: { id: string; status: string; authConfig: { id: string } }[] }>;
}

export function schedulingFromComposio(
  composio: { connectedAccounts: ComposioSchedulingAccounts; tools: ComposioTools },
  authConfigs: Partial<Record<PolledTool, string>>,
): SchedulingFor {
  const tools = Object.entries(authConfigs).filter((e): e is [PolledTool, string] => !!e[1]);
  return async (orgId) => {
    const found: SchedulingAccount[] = [];
    // One list per Composio user id: Zoho is under <orgId>:scheduling, HubSpot under <orgId>:crm.
    for (const userId of new Set(tools.map(([tool]) => USER_ID[tool](orgId)))) {
      const mine = tools.filter(([tool]) => USER_ID[tool](orgId) === userId);
      const { items } = await composio.connectedAccounts.list({ userIds: [userId], authConfigIds: mine.map(([, id]) => id), statuses: ['ACTIVE'] });
      for (const account of items) {
        const tool = mine.find(([, id]) => id === account.authConfig.id)?.[0];
        if (account.status === 'ACTIVE' && tool) found.push({ tool, run: composioRunner(composio.tools, userId, account.id) });
      }
    }
    return found;
  };
}

/**
 * From COMPOSIO_API_KEY with any of COMPOSIO_AUTH_CONFIG_ZOHO_BOOKINGS,
 * COMPOSIO_AUTH_CONFIG_ACUITY_SCHEDULING and COMPOSIO_AUTH_CONFIG_HUBSPOT; null without the key or all of them.
 */
export function schedulingFromEnv(env: NodeJS.ProcessEnv): SchedulingFor | null {
  const apiKey = env.COMPOSIO_API_KEY?.trim();
  const zoho = env.COMPOSIO_AUTH_CONFIG_ZOHO_BOOKINGS?.trim();
  const acuity = env.COMPOSIO_AUTH_CONFIG_ACUITY_SCHEDULING?.trim();
  const hubspot = env.COMPOSIO_AUTH_CONFIG_HUBSPOT?.trim();
  if (!apiKey || (!zoho && !acuity && !hubspot)) return null;
  const composio = new Composio({ apiKey, allowTracking: false });
  return schedulingFromComposio(composio as unknown as { connectedAccounts: ComposioSchedulingAccounts; tools: ComposioTools }, { zoho, acuity, hubspot });
}
