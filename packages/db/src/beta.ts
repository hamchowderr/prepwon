import type { Client } from '@libsql/client';

import { INVITE_DAYS, normalizeEmail } from './team.ts';

/**
 * Prepwon's closed beta. People join a waitlist; an admin approves or declines
 * each one. A new account may be made only for an approved email, an email
 * with a working team invite, or an admin's email (see `canSignIn`).
 */
export type BetaStatus = 'waiting' | 'approved' | 'declined';

export interface BetaSignup {
  email: string;
  website: string | null;
  status: BetaStatus;
  createdAt: string;
  decidedAt: string | null;
  decidedBy: string | null;
}

export class BetaError extends Error {}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_WEBSITE = 200;

function toSignup(r: Record<string, unknown>): BetaSignup {
  return {
    email: String(r.email),
    website: r.website == null ? null : String(r.website),
    status: r.status as BetaStatus,
    createdAt: String(r.created_at),
    decidedAt: r.decided_at == null ? null : String(r.decided_at),
    decidedBy: r.decided_by == null ? null : String(r.decided_by),
  };
}

/** Admin emails from PREPWON_ADMIN_EMAILS, comma or space separated, lower-cased. */
export function adminEmailsFromEnv(env: Record<string, string | undefined>): Set<string> {
  return new Set(
    (env.PREPWON_ADMIN_EMAILS ?? '')
      .split(/[\s,]+/)
      .map(normalizeEmail)
      .filter(Boolean),
  );
}

export function betaStore(client: Client, now: () => Date = () => new Date()) {
  const inviteCutoff = () => new Date(now().getTime() - INVITE_DAYS * 24 * 60 * 60 * 1000).toISOString();

  async function get(email: string): Promise<BetaSignup | null> {
    const { rows } = await client.execute({ sql: 'SELECT * FROM beta_signups WHERE email = ?', args: [normalizeEmail(email)] });
    return rows[0] ? toSignup(rows[0]) : null;
  }

  async function decide(email: string, status: 'approved' | 'declined', by: string): Promise<BetaSignup> {
    const address = normalizeEmail(email);
    const { rowsAffected } = await client.execute({
      sql: 'UPDATE beta_signups SET status = ?, decided_at = ?, decided_by = ? WHERE email = ?',
      args: [status, now().toISOString(), by, address],
    });
    if (rowsAffected !== 1) throw new BetaError(`${address} is not on the waitlist.`);
    return (await get(address))!;
  }

  return {
    get,

    /**
     * Puts an email on the waitlist. Joining again keeps the first row and its
     * status, and fills in the website if it was missing.
     */
    async join(email: string, website?: string | null): Promise<BetaSignup> {
      const address = normalizeEmail(email);
      if (!EMAIL.test(address) || address.length > 254) throw new BetaError('Enter an email address, like you@yourcompany.com.');
      const site = website?.trim().slice(0, MAX_WEBSITE) || null;
      await client.execute({
        sql: `INSERT INTO beta_signups (email, website, created_at) VALUES (?, ?, ?)
              ON CONFLICT (email) DO UPDATE SET website = COALESCE(beta_signups.website, excluded.website)`,
        args: [address, site, now().toISOString()],
      });
      return (await get(address))!;
    },

    /** Everyone on the list, newest first, optionally only one status. */
    async list(status?: BetaStatus): Promise<BetaSignup[]> {
      const { rows } = status
        ? await client.execute({ sql: 'SELECT * FROM beta_signups WHERE status = ? ORDER BY created_at DESC, email', args: [status] })
        : await client.execute('SELECT * FROM beta_signups ORDER BY created_at DESC, email');
      return rows.map(toSignup);
    },

    approve: (email: string, by: string) => decide(email, 'approved', by),
    decline: (email: string, by: string) => decide(email, 'declined', by),

    /**
     * Whether an email with no account yet may make one: an admin, an approved
     * waitlist email, or an email a company invited to its team.
     */
    async canSignIn(email: string, admins: ReadonlySet<string> = new Set()): Promise<boolean> {
      const address = normalizeEmail(email);
      if (admins.has(address)) return true;
      if ((await get(address))?.status === 'approved') return true;
      const { rows } = await client.execute({
        sql: 'SELECT 1 FROM org_invites WHERE email = ? AND accepted_at IS NULL AND created_at >= ? LIMIT 1',
        args: [address, inviteCutoff()],
      });
      return rows.length > 0;
    },
  };
}

export type BetaStore = ReturnType<typeof betaStore>;
