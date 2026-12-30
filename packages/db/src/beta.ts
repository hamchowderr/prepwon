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
  /** The beta form's answers, as choice keys from `BETA_QUESTIONS`; null when not given. */
  builds: BetaChoice<'builds'> | null;
  calls: BetaChoice<'calls'> | null;
  crm: BetaChoice<'crm'> | null;
}

/** The beta form's three questions: each choice's key (sent in links and stored) and its label. */
export const BETA_QUESTIONS = {
  builds: {
    'automation-ai-agency': 'Automation & AI Agency',
    'voice-ai-agency': 'Voice AI Agency',
    'solo-builder': 'Solo Builder',
    'agency-sales-team': 'Agency Sales Team',
    'website-crm-agency': 'Website & CRM Agency',
    other: 'Other',
  },
  calls: { '1-5': '1–5', '6-20': '6–20', '21+': '21+' },
  crm: { gohighlevel: 'GoHighLevel', hubspot: 'HubSpot', salesforce: 'Salesforce', other: 'Another CRM', none: 'None' },
} as const;

export type BetaQuestion = keyof typeof BETA_QUESTIONS;
export type BetaChoice<Q extends BetaQuestion> = keyof (typeof BETA_QUESTIONS)[Q] & string;
export type BetaAnswers = { [Q in BetaQuestion]: BetaChoice<Q> | null };

/** Two former choices that are one kind of business; saved sign-ups and older links still send them. */
const FORMER_BUILDS: Record<string, BetaChoice<'builds'>> = {
  'automation-agency': 'automation-ai-agency',
  'ai-automation-agency': 'automation-ai-agency',
};

/** Keeps each answer only when it is one of that question's choices; a former choice becomes its current one. */
export function cleanBetaAnswers(raw: Partial<Record<BetaQuestion, unknown>> = {}): BetaAnswers {
  const pick = <Q extends BetaQuestion>(q: Q): BetaChoice<Q> | null => {
    const given = raw[q];
    const value = q === 'builds' && typeof given === 'string' && Object.hasOwn(FORMER_BUILDS, given) ? FORMER_BUILDS[given] : given;
    return typeof value === 'string' && Object.hasOwn(BETA_QUESTIONS[q], value) ? (value as BetaChoice<Q>) : null;
  };
  return { builds: pick('builds'), calls: pick('calls'), crm: pick('crm') };
}

/** A waiting person's place in line and how many friends joined with their code. */
export interface BetaPlace {
  signup: BetaSignup;
  place: number;
  friends: number;
}

/** How many places each friend who joins with your link moves you up (owner's pick, 2026-12-21). */
export const SPOTS_PER_FRIEND = 5;

/** Someone's share code and how many friends joined with it. */
export interface Share {
  code: string;
  friends: number;
}

export class BetaError extends Error {
  override name = 'BetaError';
}

/**
 * Whether a waitlist change was refused, with a message for the person. Goes by
 * name, not class: the built web app holds two copies of this file, one for
 * pages and one for API routes, and an error from one is no instance of the other's.
 */
export const isBetaError = (error: unknown): error is BetaError => error instanceof Error && error.name === 'BetaError';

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
    ...cleanBetaAnswers({ builds: r.builds, calls: r.calls_per_month, crm: r.crm }),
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

  /** A friend's code as stored, or null when nobody has it or it is this person's own. */
  async function friendCode(ref: string | null | undefined, address: string): Promise<string | null> {
    const code = ref?.trim().toLowerCase() ?? '';
    if (!CODE.test(code)) return null;
    const { rows } = await client.execute({
      sql: `SELECT email FROM beta_signups WHERE referral_code = ?
            UNION SELECT email FROM member_shares WHERE referral_code = ?`,
      args: [code, code],
    });
    return rows.length > 0 && rows.every((r) => String(r.email) !== address) ? code : null;
  }

  /** Runs a write that saves a new share code, again with another code when that one is taken. */
  async function withNewCode(write: (code: string) => Promise<unknown>): Promise<void> {
    for (let attempt = 0; ; attempt++) {
      try {
        await write(newCode());
        return;
      } catch (error) {
        if (attempt >= 3 || !String(error).includes('referral_code')) throw error;
      }
    }
  }

  /** Everyone still waiting, by place. */
  async function queue(): Promise<BetaPlace[]> {
    const { rows } = await client.execute(
      `SELECT s.*, (SELECT COUNT(*) FROM beta_signups f WHERE f.referred_by = s.referral_code AND f.email <> s.email) AS friends
       FROM beta_signups s WHERE s.status = 'waiting' ORDER BY s.created_at, s.rowid`,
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
     * `answers` are the beta form's; one that is not a listed choice is dropped,
     * and joining again fills in only answers that were missing.
     */
    async join(
      email: string,
      website?: string | null,
      ref?: string | null,
      answers?: Partial<Record<BetaQuestion, unknown>>,
    ): Promise<BetaSignup> {
      const address = normalizeEmail(email);
      if (!EMAIL.test(address) || address.length > 254) throw new BetaError('Enter an email address, like you@yourcompany.com.');
      const site = website?.trim().slice(0, MAX_WEBSITE) || null;
      const { builds, calls, crm } = cleanBetaAnswers(answers);
      const referredBy = await friendCode(ref, address);
      await withNewCode((code) =>
        client.execute({
          sql: `INSERT INTO beta_signups (email, website, created_at, referral_code, referred_by, builds, calls_per_month, crm)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT (email) DO UPDATE SET website = COALESCE(beta_signups.website, excluded.website),
                  referral_code = COALESCE(beta_signups.referral_code, excluded.referral_code),
                  builds = COALESCE(beta_signups.builds, excluded.builds),
                  calls_per_month = COALESCE(beta_signups.calls_per_month, excluded.calls_per_month),
                  crm = COALESCE(beta_signups.crm, excluded.crm)`,
          args: [address, site, now().toISOString(), code, referredBy, builds, calls, crm],
        }),
      );
      return (await get(address))!;
    },

    queue,

    /** One waiting person's place, or null when the email isn't waiting. */
    async placeOf(email: string): Promise<BetaPlace | null> {
      const address = normalizeEmail(email);
      return (await queue()).find((p) => p.signup.email === address) ?? null;
    },

    /**
     * The share code of someone who can sign in: the one from their waitlist
     * row, or one made for them now. Counts friends on the waitlist and friends
     * who signed up directly.
     */
    async shareOf(email: string): Promise<Share> {
      const address = normalizeEmail(email);
      let code = (await get(address))?.referralCode ?? null;
      if (!code) {
        await withNewCode((fresh) =>
          client.execute({
            sql: 'INSERT INTO member_shares (email, referral_code, created_at) VALUES (?, ?, ?) ON CONFLICT (email) DO NOTHING',
            args: [address, fresh, now().toISOString()],
          }),
        );
        const { rows } = await client.execute({ sql: 'SELECT referral_code FROM member_shares WHERE email = ?', args: [address] });
        code = String(rows[0]!.referral_code);
      }
      // Someone can have a code in both tables; links with either one count.
      const { rows } = await client.execute({
        sql: `WITH mine AS (SELECT referral_code FROM beta_signups WHERE email = ?1 UNION SELECT referral_code FROM member_shares WHERE email = ?1)
              SELECT COUNT(*) AS friends FROM (
                SELECT email FROM beta_signups WHERE referred_by IN (SELECT referral_code FROM mine)
                UNION SELECT email FROM member_shares WHERE referred_by IN (SELECT referral_code FROM mine)
              ) WHERE email <> ?1`,
        args: [address],
      });
      return { code, friends: Number(rows[0]!.friends) };
    },

    /**
     * Credits the friend whose link brought someone who signed up directly,
     * without the waitlist. The first one counts; a waitlist row already says
     * who referred them. An unknown code or your own credits nobody.
     */
    async creditSignUp(email: string, ref: string): Promise<boolean> {
      const address = normalizeEmail(email);
      const referredBy = await friendCode(ref, address);
      if (!referredBy || (await get(address))) return false;
      let added = 0;
      await withNewCode(async (code) => {
        const done = await client.execute({
          sql: 'INSERT INTO member_shares (email, referral_code, referred_by, created_at) VALUES (?, ?, ?, ?) ON CONFLICT (email) DO NOTHING',
          args: [address, code, referredBy, now().toISOString()],
        });
        added = done.rowsAffected;
      });
      return added === 1;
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
