import type { Client } from '@libsql/client';
import { createStep, createWorkflow } from '@mastra/core/workflows';
import type { ControlDb } from '@prepwon/db';
import { z } from 'zod';

import type { NewNotice, Notify } from './store.ts';

/** A notice whose day has come. */
interface DueNotice extends NewNotice {
  /** What the notice is about, such as `trial-ending:<booking>`. A key is sent once, ever. */
  key: string;
  /** Work to do once before the notice goes, such as drafting an email. If it fails, the notice still goes. */
  prepare?: () => Promise<void>;
}

/** Looks through one org for notices that are due. `today` is the calendar day in `DAILY_ZONE`, YYYY-MM-DD. */
export type DailyCheck = (org: { db: Client; orgId: string; now: Date; today: string }) => Promise<DueNotice[]>;

interface DailyDeps {
  control: ControlDb;
  notify: Notify;
  checks: readonly DailyCheck[];
  now?: () => Date;
}

/** Where a day starts and ends for the checks. */
export const DAILY_ZONE = 'America/Los_Angeles';

const dayIn = (at: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: DAILY_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(at);

const logFailure = (what: string, error: unknown) => console.error(`[DAILY] ${what} failed: ${error instanceof Error ? error.message : String(error)}`);

/**
 * Sends every org's due notices, each key once. The key is saved before the
 * notice goes, so two servers running at the same time send one; it is taken
 * back when sending fails, so the next day tries again. A failure stops
 * nothing but itself. Returns how many notices went.
 */
export async function runDailyChecks({ control, notify, checks, now: clock = () => new Date() }: DailyDeps): Promise<number> {
  const now = clock();
  const today = dayIn(now);
  let sent = 0;

  const send = async (db: Client, orgId: string, { key, prepare, ...notice }: DueNotice) => {
    const claimed = await db.execute({ sql: 'INSERT INTO reminders_sent (key, sent_at) VALUES (?, ?) ON CONFLICT (key) DO NOTHING', args: [key, now.toISOString()] });
    if (claimed.rowsAffected === 0) return;
    await prepare?.().catch((error: unknown) => logFailure(`preparing ${key} for ${orgId}`, error));
    try {
      await notify(orgId, notice);
      sent += 1;
    } catch (error) {
      await db.execute({ sql: 'DELETE FROM reminders_sent WHERE key = ?', args: [key] });
      throw error;
    }
  };

  for (const { id: orgId } of await control.listOrgs()) {
    for (const check of checks) {
      try {
        const db = await control.openOrgDb(orgId);
        for (const due of await check({ db, orgId, now, today })) await send(db, orgId, due).catch((error: unknown) => logFailure(`sending ${due.key} for ${orgId}`, error));
      } catch (error) {
        logFailure(`a check for ${orgId}`, error);
      }
    }
  }
  return sent;
}

const Sent = z.object({ sent: z.number() });

/** The checks as a workflow Mastra's scheduler starts each morning. */
export function createDailyWorkflow(deps: DailyDeps) {
  const check = createStep({ id: 'check', inputSchema: z.object({}), outputSchema: Sent, execute: async () => ({ sent: await runDailyChecks(deps) }) });
  return createWorkflow({ id: 'daily', inputSchema: z.object({}), outputSchema: Sent, schedule: { cron: '0 8 * * *', timezone: DAILY_ZONE, inputData: {} } })
    .then(check)
    .commit();
}
