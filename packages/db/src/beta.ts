import { randomBytes } from 'node:crypto';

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
  referralCode: string | null;
  referredBy: string | null;
}

/** A waiting person's place in line and how many friends joined with their code. */
export interface BetaPlace {
  signup: BetaSignup;
  place: number;
  friends: number;
}

/** How many places each friend who joins with your link moves you up (owner's pick, 2026-12-21). */
export const SPOTS_PER_FRIEND = 5;

export class BetaError extends Error {}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_WEBSITE = 200;
const CODE = /^[a-z0-9]{6,16}$/;

/** A share code: 8 lower-case letters and digits, without look-alikes. */
function newCode(): string {
  const letters = 'abcdefghjkmnpqrstuvwxyz23456789';
  return [...randomBytes(8)].map((b) => letters[b % letters.length]).join('');
}

/**
 * Orders waiting rows by place: join order, moved up `SPOTS_PER_FRIEND` places
 * for each friend. Someone who moves up lands ahead of the person already at
 * that place; other ties go to whoever joined first. Rows arrive oldest first.
 */
export function rankWaiting(rows: { signup: BetaSignup; friends: number }[]): BetaPlace[] {
  return rows
    .map((row, index) => ({ ...row, score: index - SPOTS_PER_FRIEND * row.friends, index }))
    .sort((a, b) => a.score - b.score || b.friends - a.friends || a.index - b.index)
    .map(({ signup, friends }, i) => ({ signup, friends, place: i + 1 }));
}

function toSignup(r: Record<string, unknown>): BetaSignup {
  return {
    email: String(r.email),
    website: r.website == null ? null : String(r.website),
    status: r.status as BetaStatus,
    createdAt: String(r.created_at),
    decidedAt: r.decided_at == null ? null : String(r.decided_at),
    decidedBy: r.decided_by == null ? null : String(r.decided_by),
    referralCode: r.referral_code == null ? null : String(r.referral_code),
    referredBy: r.referred_by == null ? null : String(r.referred_by),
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

  /** Everyone still waiting, by place. */
  async function queue(): Promise<BetaPlace[]> {
    const { rows } = await client.execute(
      `SELECT s.*, (SELECT COUNT(*) FROM beta_signups f WHERE f.referred_by = s.referral_code AND f.email <> s.email) AS friends
       FROM beta_signups s WHERE s.status = 'waiting' ORDER BY s.created_at, s.email`,
    );
    return rankWaiting(rows.map((r) => ({ signup: toSignup(r), friends: Number(r.friends) })));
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
     * Puts an email on the waitlist. Joining again keeps the first row, its
     * status and who referred it, and fills in the website if it was missing.
     * `ref` is a friend's share code; an unknown code or your own credits nobody.
     */
    async join(email: string, website?: string | null, ref?: string | null): Promise<BetaSignup> {
      const address = normalizeEmail(email);
      if (!EMAIL.test(address) || address.length > 254) throw new BetaError('Enter an email address, like you@yourcompany.com.');
      const site = website?.trim().slice(0, MAX_WEBSITE) || null;
      const code = ref?.trim().toLowerCase() ?? '';
      let referredBy: string | null = null;
      if (CODE.test(code)) {
        const { rows } = await client.execute({ sql: 'SELECT email FROM beta_signups WHERE referral_code = ?', args: [code] });
        if (rows[0] && String(rows[0].email) !== address) referredBy = code;
      }
      for (let attempt = 0; ; attempt++) {
        try {
          await client.execute({
            sql: `INSERT INTO beta_signups (email, website, created_at, referral_code, referred_by) VALUES (?, ?, ?, ?, ?)
                  ON CONFLICT (email) DO UPDATE SET website = COALESCE(beta_signups.website, excluded.website),
                    referral_code = COALESCE(beta_signups.referral_code, excluded.referral_code)`,
            args: [address, site, now().toISOString(), newCode(), referredBy],
          });
          break;
        } catch (error) {
          // A new code that happens to match another row's: try a fresh one.
          if (attempt >= 3 || !String(error).includes('referral_code')) throw error;
        }
      }
      return (await get(address))!;
    },

    queue,

    /** One waiting person's place, or null when the email isn't waiting. */
    async placeOf(email: string): Promise<BetaPlace | null> {
      const address = normalizeEmail(email);
      return (await queue()).find((p) => p.signup.email === address) ?? null;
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
