import type { Client } from '@libsql/client';
import { liveCallOf, orgLibrary, pastWorkStore, resultsStore } from '@prepwon/db';
import { type CallState, demoFor, type FollowUpPage, agreedPage, type Example, exampleFor, withKeeps, withProof, type OptionKey, type Report } from '@prepwon/domain';
import { LocalFilesystem } from '@mastra/core/workspace';
import { S3Filesystem } from '@mastra/s3';

import type { CallNotes } from '../aftercall/notes.ts';
import { keepsStore } from '../company/keeps.ts';
import type { FollowUpInput } from './draft.ts';

/** Where page files are kept: the org's workspace (R2 in production, a folder otherwise). */
export interface PageFiles {
  readFile(path: string, options?: { encoding?: BufferEncoding }): Promise<string | Buffer>;
  writeFile(path: string, content: string, options?: { recursive?: boolean }): Promise<void>;
}

/**
 * The workspace filesystem for follow-up pages: Cloudflare R2 when
 * `R2_BUCKET`, `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID` and `R2_SECRET_ACCESS_KEY`
 * are set, else `<dataDir>/workspace` on disk.
 */
export function pageFilesFromEnv(env: NodeJS.ProcessEnv, dataDir: string): PageFiles {
  const { R2_BUCKET, R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY } = env;
  if (R2_BUCKET && R2_ACCOUNT_ID && R2_ACCESS_KEY_ID && R2_SECRET_ACCESS_KEY) {
    return new S3Filesystem({
      bucket: R2_BUCKET,
      region: 'auto',
      endpoint: `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
      accessKeyId: R2_ACCESS_KEY_ID,
      secretAccessKey: R2_SECRET_ACCESS_KEY,
      prefix: 'prepwon/',
    });
  }
  return new LocalFilesystem({ basePath: `${dataDir}/workspace` });
}

export type FollowUpStatus = 'draft' | 'published';

export interface FollowUp {
  bookingId: string;
  status: FollowUpStatus;
  page: FollowUpPage;
  publishedAt: string | null;
  acceptedAt: string | null;
  acceptedName: string | null;
  /** When the pay link was paid, as Stripe or the rep said; null until then. */
  paidAt: string | null;
  opens: number;
  lastOpenedAt: string | null;
  /** The pay link on the page, if any. */
  pay: Pay | null;
  /** The follow-up email draft, once written. */
  email: { subject: string; body: string; writtenAt: string; to: string | null } | null;
}

export type PaySource = 'stripe' | 'rep';

export interface Pay {
  url: string;
  source: PaySource;
  /** Stripe's id for a link Prepwon made, so it can be switched off when the price changes. */
  linkId: string | null;
  /** The one-time total a Stripe link charges; null on a rep's link, or when the services changed since it was made. */
  amount: number | null;
  /** What a Stripe link charges every month, the first month at payment; null when it charges nothing monthly. */
  monthly: number | null;
}

const str = (v: unknown) => (typeof v === 'string' ? v : null);
const num = (v: unknown) => (typeof v === 'number' ? v : null);
const parse = <T>(v: unknown): T | null => {
  if (typeof v !== 'string') return null;
  try {
    return JSON.parse(v) as T;
  } catch {
    return null;
  }
};

const pagePath = (orgId: string, bookingId: string) => `follow-ups/${orgId}/${bookingId}.json`;

/** The rep whose calendar the call is on, or null when no one calendar holds it. */
export async function callRep(db: Client, bookingId: string): Promise<string | null> {
  const { rows } = await db.execute({
    sql: 'SELECT DISTINCT c.user_id FROM calendar_bots b JOIN calendars c ON c.id = b.calendar_id WHERE b.booking_id = ?',
    args: [bookingId],
  });
  return rows.length === 1 ? str(rows[0]!.user_id) : null;
}

/** The prospect as notices name them. The name is the booking's, never what a visitor typed. */
export const prospectOf = ({ to: { name, company } }: Pick<FollowUpPage, 'to'>) => (company && company !== name ? `${name} at ${company}` : name);

/** One org's follow-up pages: words in the workspace files, state and opens in the org's database. */
export function followUpStore(db: Client, files: PageFiles, orgId: string, now: () => Date = () => new Date()) {
  /** The one example this booking's page can show, or null when its industry has none. */
  async function exampleOf(bookingId: string): Promise<Example | null> {
    const row = (await db.execute({ sql: "SELECT json_extract(content, '$.industry') AS industry FROM reports WHERE booking_id = ?", args: [bookingId] })).rows[0];
    return exampleFor(str(row?.industry), await pastWorkStore(db).list());
  }

  async function read(bookingId: string): Promise<FollowUp | null> {
    const row = (await db.execute({ sql: 'SELECT * FROM follow_ups WHERE booking_id = ?', args: [bookingId] })).rows[0];
    if (!row) return null;
    let page: FollowUpPage | null = null;
    try {
      page = parse<FollowUpPage>(String(await files.readFile(pagePath(orgId, bookingId), { encoding: 'utf-8' })));
    } catch {
      page = null;
    }
    if (!page) return null;
    // The agency's answers and example as they are now, until the prospect accepts: `accept` saves them with the page.
    if (page.blocks && !row.accepted_at) {
      const example = await exampleOf(bookingId);
      page = { ...page, blocks: withProof(withKeeps(page.blocks, await keepsStore(db).get()), example?.own || page.addExample ? example : null) };
    }
    const opens = (
      await db.execute({ sql: "SELECT COUNT(*) AS n, MAX(at) AS last FROM follow_up_events WHERE booking_id = ? AND kind = 'open'", args: [bookingId] })
    ).rows[0]!;
    return {
      bookingId,
      status: row.status as FollowUpStatus,
      page,
      publishedAt: str(row.published_at),
      acceptedAt: str(row.accepted_at),
      acceptedName: str(row.accepted_name),
      paidAt: str(row.paid_at),
      opens: Number(opens.n ?? 0),
      lastOpenedAt: str(opens.last),
      pay:
        typeof row.pay_url === 'string' && (row.pay_source === 'stripe' || row.pay_source === 'rep')
          ? { url: row.pay_url, source: row.pay_source, linkId: str(row.pay_link_id), amount: num(row.pay_amount), monthly: num(row.pay_monthly) }
          : null,
      email:
        typeof row.email_subject === 'string' && typeof row.email_body === 'string'
          ? { subject: row.email_subject, body: row.email_body, writtenAt: str(row.email_at) ?? '', to: await prospectEmail(bookingId) }
          : null,
    };
  }

  async function prospectEmail(bookingId: string): Promise<string | null> {
    return str((await db.execute({ sql: 'SELECT prospect_email FROM bookings WHERE id = ?', args: [bookingId] })).rows[0]?.prospect_email);
  }

  return {
    read,
    exampleOf,

    /** What the draft is written from, or null when the booking is not in this org. */
    async input(bookingId: string): Promise<FollowUpInput | null> {
      const b = (
        await db.execute({
          sql: `SELECT b.payload, b.prospect_email, r.content AS report
                FROM bookings b LEFT JOIN reports r ON r.booking_id = b.id WHERE b.id = ?`,
          args: [bookingId],
        })
      ).rows[0];
      if (!b) return null;
      const report = parse<Report>(b.report);
      const payload = parse<{ prospectName?: string }>(b.payload) ?? {};
      const profile = (await db.execute('SELECT approved FROM company_profile WHERE id = 1')).rows[0];
      const approved = parse<{ summary?: string }>(profile?.approved);
      const services = (await orgLibrary(db).services()).map((s) => ({ ...s, demo: demoFor(s.templateId) }));
      const recorded = (
        await db.execute({ sql: 'SELECT transcript, typed, notes FROM call_notes WHERE booking_id = ? AND (transcript IS NOT NULL OR typed IS NOT NULL) ORDER BY created_at DESC LIMIT 1', args: [bookingId] })
      ).rows[0];
      const prospectName = payload.prospectName ?? str(b.prospect_email) ?? 'there';
      return {
        company: { name: '', summary: approved?.summary ?? null },
        prospect: { name: prospectName, company: report?.company.name || prospectName },
        report,
        call: await liveCallOf(db, bookingId),
        services,
        notes: parse<CallNotes>(recorded?.notes),
        transcript: str(recorded?.transcript),
        typed: str(recorded?.typed),
      };
    },

    /** Saves the page's words; a new page starts as a draft, an edited one keeps its state. */
    async save(bookingId: string, page: FollowUpPage): Promise<void> {
      await files.writeFile(pagePath(orgId, bookingId), JSON.stringify(page), { recursive: true });
      const at = now().toISOString();
      await db.execute({
        sql: `INSERT INTO follow_ups (booking_id, status, created_at, updated_at) VALUES (?, 'draft', ?, ?)
              ON CONFLICT (booking_id) DO UPDATE SET updated_at = excluded.updated_at`,
        args: [bookingId, at, at],
      });
    },

    async publish(bookingId: string): Promise<boolean> {
      const at = now().toISOString();
      const r = await db.execute({
        sql: "UPDATE follow_ups SET status = 'published', published_at = COALESCE(published_at, ?), updated_at = ? WHERE booking_id = ?",
        args: [at, at, bookingId],
      });
      return r.rowsAffected > 0;
    },

    /** The call and the rep's recorded outcome, for the follow-up email. */
    async emailContext(bookingId: string): Promise<{ call: CallState | null; outcome: { stage: string; nextStep: string | null; nextAt: string | null } | null; decider: string | null }> {
      const deal = (await db.execute({ sql: 'SELECT stage, next_step, next_at FROM deals WHERE booking_id = ?', args: [bookingId] })).rows[0];
      const noted = (await db.execute({ sql: "SELECT notes FROM call_notes WHERE booking_id = ? ORDER BY updated_at DESC LIMIT 1", args: [bookingId] })).rows[0];
      const heard = await liveCallOf(db, bookingId);
      return {
        call: heard,
        decider: parse<{ decider?: string | null }>(noted?.notes)?.decider ?? heard?.decider?.role ?? null,
        outcome: deal ? { stage: String(deal.stage), nextStep: str(deal.next_step), nextAt: str(deal.next_at) } : null,
      };
    },

    async saveEmail(bookingId: string, email: { subject: string; body: string }): Promise<void> {
      const at = now().toISOString();
      await db.execute({
        sql: 'UPDATE follow_ups SET email_subject = ?, email_body = ?, email_at = ?, updated_at = ? WHERE booking_id = ?',
        args: [email.subject, email.body, at, at, bookingId],
      });
    },

    /** Sets or clears the page's pay link. */
    async setPay(bookingId: string, pay: Pay | null): Promise<void> {
      await db.execute({
        sql: 'UPDATE follow_ups SET pay_url = ?, pay_source = ?, pay_link_id = ?, pay_amount = ?, pay_monthly = ?, updated_at = ? WHERE booking_id = ?',
        args: [pay?.url ?? null, pay?.source ?? null, pay?.linkId ?? null, pay?.amount ?? null, pay?.monthly ?? null, now().toISOString(), bookingId],
      });
    },

    /** Records that the accepted page was paid, keeping the first time, or takes it back. */
    async setPaid(bookingId: string, paid: boolean): Promise<void> {
      await db.execute({
        sql: 'UPDATE follow_ups SET paid_at = CASE WHEN ? THEN COALESCE(paid_at, ?) END WHERE booking_id = ? AND accepted_at IS NOT NULL',
        args: [paid ? 1 : 0, now().toISOString(), bookingId],
      });
    },

    /** Records an open of a published page; true when it is the page's first. */
    async opened(bookingId: string): Promise<boolean> {
      const r = await db.execute({ sql: "INSERT INTO follow_up_events (booking_id, kind, at) VALUES (?, 'open', ?)", args: [bookingId, now().toISOString()] });
      const first = (await db.execute({ sql: "SELECT MIN(id) AS id FROM follow_up_events WHERE booking_id = ? AND kind = 'open'", args: [bookingId] })).rows[0];
      return Number(first?.id) === Number(r.lastInsertRowid);
    },

    rep: (bookingId: string) => callRep(db, bookingId),

    /**
     * The prospect accepts: recorded once, and the deal becomes Won unless the
     * rep already recorded an outcome of Won or Lost. True the first time. With
     * `serviceIds` the page keeps only those lines, and with `option` only that
     * way to start, so the deal and the pay link are for what they chose.
     */
    async accept(bookingId: string, name: string, choice: { serviceIds?: string[]; option?: OptionKey } = {}): Promise<boolean> {
      const at = now().toISOString();
      const page = (await read(bookingId))?.page;
      const r = await db.execute({
        sql: 'UPDATE follow_ups SET accepted_at = ?, accepted_name = ?, updated_at = ? WHERE booking_id = ? AND accepted_at IS NULL',
        args: [at, name, at, bookingId],
      });
      if (r.rowsAffected === 0) return false;
      await db.execute({ sql: "INSERT INTO follow_up_events (booking_id, kind, at) VALUES (?, 'accept', ?)", args: [bookingId, at] });
      // Saved as they saw it, so what they agreed to does not change with the agency's settings.
      const kept = page && agreedPage(page, choice);
      if (kept) await files.writeFile(pagePath(orgId, bookingId), JSON.stringify(kept), { recursive: true });
      const report = parse<Report>((await db.execute({ sql: 'SELECT content FROM reports WHERE booking_id = ?', args: [bookingId] })).rows[0]?.content);
      const agreed = kept ?? page;
      for (const { serviceId, name: service, trial } of agreed?.lines ?? [])
        if (trial)
          await db.execute({
            sql: 'INSERT INTO trials (booking_id, service_id, service, who, days, ends_at) VALUES (?, ?, ?, ?, ?, ?)',
            args: [bookingId, serviceId, service, prospectOf(agreed!), trial.days, new Date(Date.parse(at) + trial.days * 86_400_000).toISOString()],
          });
      await db.execute({
        sql: `INSERT INTO deals (booking_id, stage, reason, value, monthly, playbook, lever, updated_by, created_at, updated_at)
              VALUES (?, 'won', ?, ?, ?, ?, ?, 'prospect', ?, ?)
              ON CONFLICT (booking_id) DO UPDATE SET stage = 'won', reason = excluded.reason, value = COALESCE(deals.value, excluded.value),
                monthly = COALESCE(deals.monthly, excluded.monthly),
                updated_by = excluded.updated_by, updated_at = excluded.updated_at
              WHERE deals.stage NOT IN ('won', 'lost')`,
        args: [bookingId, `Accepted the follow-up page (${name})${agreed?.picked ? `: ${agreed.picked}` : ''}`, agreed?.total ?? null, agreed?.monthly ?? null, report?.focus?.playbook ?? null, report?.focus?.lever ?? null, at, at],
      });
      await resultsStore(db, now).keep(bookingId);
      return true;
    },
  };
}

export type FollowUpStore = ReturnType<typeof followUpStore>;
