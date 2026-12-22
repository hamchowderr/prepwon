import type { ControlDb } from '@prepwon/db';
import type { ModelMeter } from '@prepwon/models';

import type { Notify } from '../notices/store.ts';

/**
 * Monthly caps on what a company uses of the platform's own keys: notetaker
 * minutes (Recall), research runs (Firecrawl and models), model tokens and
 * practice call minutes (ThunderPhone).
 * Counts live in the control database per company per calendar month (UTC), so
 * they start again on the 1st. Each paid step asks `check` first; at the cap it
 * does not run, tells the company once a month, and says why where it would
 * have shown its result.
 */
export type UsageKind = 'bot_minutes' | 'research_runs' | 'model_tokens' | 'practice_minutes';
export const USAGE_KINDS: readonly UsageKind[] = ['bot_minutes', 'research_runs', 'model_tokens', 'practice_minutes'];

/** A cap per kind; null means no cap. */
export type UsageLimits = Record<UsageKind, number | null>;

/** The server's default caps: PREPWON_LIMIT_BOT_MINUTES, PREPWON_LIMIT_RESEARCH_RUNS, PREPWON_LIMIT_MODEL_TOKENS, PREPWON_LIMIT_PRACTICE_MINUTES. Unset or blank: no cap. */
export function usageLimitsFromEnv(env: NodeJS.ProcessEnv): UsageLimits {
  const read = (k: string) => {
    const v = env[k]?.trim();
    if (!v) return null;
    const n = Number(v);
    if (!Number.isFinite(n) || n < 0) throw new Error(`${k} must be a number of 0 or more`);
    return n;
  };
  return {
    bot_minutes: read('PREPWON_LIMIT_BOT_MINUTES'),
    research_runs: read('PREPWON_LIMIT_RESEARCH_RUNS'),
    model_tokens: read('PREPWON_LIMIT_MODEL_TOKENS'),
    practice_minutes: read('PREPWON_LIMIT_PRACTICE_MINUTES'),
  };
}

export interface CapReached {
  kind: UsageKind;
  used: number;
  limit: number;
  /** What the company sees, with the day counts start again. */
  message: string;
}

/** A model call refused at the token cap. */
export class CapReachedError extends Error {
  constructor(readonly cap: CapReached) {
    super(cap.message);
    this.name = 'CapReachedError';
  }
}

export const isCapReached = (error: unknown): error is CapReachedError => error instanceof CapReachedError;

const monthOf = (d: Date) => d.toISOString().slice(0, 7);
/** The 1st of the next month, e.g. "January 1". */
function resetDay(d: Date): string {
  const next = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1));
  return next.toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' });
}

const fmt = (n: number) => Math.round(n).toLocaleString('en-US');

export function capMessage(kind: UsageKind, limit: number, now: Date): string {
  const back = resetDay(now);
  switch (kind) {
    case 'bot_minutes':
      return `Your company used its ${fmt(limit)} notetaker minutes for this month, so new meetings get no notetaker until ${back}.`;
    case 'research_runs':
      return `Your company used its ${fmt(limit)} reports for this month, so new bookings get no research until ${back}.`;
    case 'model_tokens':
      return `Your company used its AI allowance for this month, so notes, reports and live help pause until ${back}.`;
    case 'practice_minutes':
      return `Your company used its ${fmt(limit)} practice minutes for this month, so practice calls pause until ${back}.`;
  }
}

export interface UsageItem {
  kind: UsageKind;
  used: number;
  limit: number | null;
}

export interface UsageDeps {
  control: ControlDb;
  defaults: UsageLimits;
  /** Tells every member the first time a cap is reached in a month. */
  notify?: Notify;
  now?: () => Date;
}

export function usageMeter(deps: UsageDeps) {
  const { control } = deps;
  const now = deps.now ?? (() => new Date());

  async function limits(orgId: string): Promise<UsageLimits> {
    const r = (await control.client.execute({ sql: 'SELECT bot_minutes, research_runs, model_tokens, practice_minutes FROM org_limits WHERE org_id = ?', args: [orgId] })).rows[0];
    const pick = (kind: UsageKind) => {
      const own = r?.[kind];
      if (own === null || own === undefined) return deps.defaults[kind];
      return Number(own) < 0 ? null : Number(own);
    };
    return { bot_minutes: pick('bot_minutes'), research_runs: pick('research_runs'), model_tokens: pick('model_tokens'), practice_minutes: pick('practice_minutes') };
  }

  async function used(orgId: string, month = monthOf(now())): Promise<Record<UsageKind, number>> {
    const r = (await control.client.execute({ sql: 'SELECT bot_minutes, research_runs, model_tokens, practice_minutes FROM org_usage WHERE org_id = ? AND month = ?', args: [orgId, month] })).rows[0];
    return { bot_minutes: Number(r?.bot_minutes ?? 0), research_runs: Number(r?.research_runs ?? 0), model_tokens: Number(r?.model_tokens ?? 0), practice_minutes: Number(r?.practice_minutes ?? 0) };
  }

  /** Tells every member, once per kind per month. */
  async function tell(orgId: string, cap: CapReached) {
    if (!deps.notify) return;
    const month = monthOf(now());
    await control.client.execute({ sql: 'INSERT INTO org_usage (org_id, month) VALUES (?, ?) ON CONFLICT DO NOTHING', args: [orgId, month] });
    const first = await control.client.execute({
      sql: `UPDATE org_usage SET told = json_insert(told, '$[#]', ?)
            WHERE org_id = ? AND month = ? AND NOT EXISTS (SELECT 1 FROM json_each(org_usage.told) WHERE value = ?) RETURNING org_id`,
      args: [cap.kind, orgId, month, cap.kind],
    });
    if (first.rows[0]) await deps.notify(orgId, { userId: null, kind: 'usage_cap', text: cap.message, link: '/app/settings' });
  }

  const meter = {
    limits,
    used,

    /** Null when the company may go on; the cap it reached otherwise (and it is told once). */
    async check(orgId: string, kind: UsageKind): Promise<CapReached | null> {
      const limit = (await limits(orgId))[kind];
      if (limit === null) return null;
      const u = (await used(orgId))[kind];
      if (u < limit) return null;
      const cap = { kind, used: u, limit, message: capMessage(kind, limit, now()) };
      await tell(orgId, cap);
      return cap;
    },

    /** Adds to this month's count. */
    async add(orgId: string, kind: UsageKind, amount: number): Promise<void> {
      if (!(amount > 0)) return;
      await control.client.execute({
        sql: `INSERT INTO org_usage (org_id, month, ${kind}) VALUES (?, ?, ?)
              ON CONFLICT (org_id, month) DO UPDATE SET ${kind} = ${kind} + excluded.${kind}`,
        args: [orgId, monthOf(now()), amount],
      });
    },

    /** Meters model calls made for this company: refused at the token cap, counted after. */
    model(orgId: string): ModelMeter {
      return {
        before: async () => {
          const cap = await meter.check(orgId, 'model_tokens');
          if (cap) throw new CapReachedError(cap);
        },
        after: (tokens) => meter.add(orgId, 'model_tokens', tokens),
      };
    },

    /** This month's use against each cap, for the app. Practice minutes show once a company has a cap on them or used some. */
    async summary(orgId: string): Promise<{ month: string; resetsOn: string; items: UsageItem[] }> {
      const [l, u] = await Promise.all([limits(orgId), used(orgId)]);
      return {
        month: monthOf(now()),
        resetsOn: resetDay(now()),
        items: USAGE_KINDS.map((kind) => ({ kind, used: u[kind], limit: l[kind] })).filter((i) => i.kind !== 'practice_minutes' || i.limit !== null || i.used > 0),
      };
    },
  };
  return meter;
}

export type UsageMeter = ReturnType<typeof usageMeter>;
