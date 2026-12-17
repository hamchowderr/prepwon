import { Composio } from '@composio/core';
import { type ComposioTools, composioRunner, type ToolRunner } from '@prepwon/crm';
import type { ControlDb } from '@prepwon/db';
import { APPOINTMENT_READERS, type PolledTool, type ToolDelivery } from '@prepwon/domain';

import type { Client } from '@libsql/client';

import { type Applied, deliveryIntake, type Intake } from './intake.ts';

/**
 * Booking tools read through the company's connected account (Zoho Bookings),
 * for tools with no webhook a company can set up itself. The Connections page
 * links each through a Composio Connect Link under the user id
 * `<orgId>:scheduling`; a timed check lists the account's appointments and
 * runs each through the same intake as a webhook delivery, keyed by the tool's
 * booking id, so a repeat changes nothing, a new start time is a move and a
 * cancelled appointment cancels the booking.
 */
export const schedulingUserId = (orgId: string) => `${orgId}:scheduling`;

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

const LISTERS: Record<PolledTool, (run: ToolRunner, now: Date) => Promise<unknown[]>> = { zoho: listZohoAppointments };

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
    if (!tools.length) return [];
    const userId = schedulingUserId(orgId);
    const { items } = await composio.connectedAccounts.list({ userIds: [userId], authConfigIds: tools.map(([, id]) => id), statuses: ['ACTIVE'] });
    return items.flatMap((account) => {
      const tool = tools.find(([, id]) => id === account.authConfig.id)?.[0];
      return account.status === 'ACTIVE' && tool ? [{ tool, run: composioRunner(composio.tools, userId, account.id) }] : [];
    });
  };
}

/** From COMPOSIO_API_KEY and COMPOSIO_AUTH_CONFIG_ZOHO_BOOKINGS; null when either is missing. */
export function schedulingFromEnv(env: NodeJS.ProcessEnv): SchedulingFor | null {
  const apiKey = env.COMPOSIO_API_KEY?.trim();
  const zoho = env.COMPOSIO_AUTH_CONFIG_ZOHO_BOOKINGS?.trim();
  if (!apiKey || !zoho) return null;
  const composio = new Composio({ apiKey, allowTracking: false });
  return schedulingFromComposio(composio as unknown as { connectedAccounts: ComposioSchedulingAccounts; tools: ComposioTools }, { zoho });
}
