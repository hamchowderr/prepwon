import { type ControlDb, resultsStore } from "@prepwon/db";
import type { DealStage, Outcome, Report } from "@prepwon/domain";

type Client = Awaited<ReturnType<ControlDb["openOrgDb"]>>;
type Row = Record<string, unknown>;

/** A booked call's outcome, with who and what it was for. */
export interface Deal extends Outcome {
  bookingId: string;
  company: string;
  prospect: string;
  playbook: string | null;
  updatedAt: string;
  startsAt: string | null;
}

const str = (v: unknown) => (typeof v === "string" ? v : null);

function parse<T>(v: unknown): T | null {
  if (typeof v !== "string") return null;
  try {
    return JSON.parse(v) as T;
  } catch {
    return null;
  }
}

function toDeal(r: Row): Deal {
  const report = parse<Pick<Report, "company">>(r.report_content);
  const payload = parse<{ prospectName?: string }>(r.payload) ?? {};
  const prospect = payload.prospectName ?? str(r.prospect_email) ?? "Unnamed prospect";
  return {
    bookingId: String(r.booking_id),
    stage: r.stage as DealStage,
    reason: str(r.reason),
    nextStep: str(r.next_step),
    nextAt: str(r.next_at),
    value: typeof r.value === "number" ? r.value : null,
    monthly: typeof r.monthly === "number" ? r.monthly : null,
    playbook: str(r.playbook),
    company: report?.company?.name || prospect,
    prospect,
    updatedAt: String(r.updated_at),
    startsAt: str(r.starts_at),
  };
}

const SELECT = `SELECT d.*, b.payload, b.prospect_email, b.starts_at, r.content AS report_content
  FROM deals d JOIN bookings b ON b.id = d.booking_id LEFT JOIN reports r ON r.booking_id = d.booking_id`;

/**
 * Records how a booked call went, replacing any earlier outcome. The report's
 * playbook and focus lever are copied onto the deal when it is first saved, so
 * win rates per playbook do not move when the report is redone. False when the
 * booking is not in this org's database.
 */
export async function saveOutcome(db: Client, bookingId: string, outcome: Outcome, userId: string, now: Date = new Date()): Promise<boolean> {
  const booking = (
    await db.execute({ sql: "SELECT r.content FROM bookings b LEFT JOIN reports r ON r.booking_id = b.id WHERE b.id = ?", args: [bookingId] })
  ).rows[0];
  if (!booking) return false;
  const focus = parse<Pick<Report, "focus">>((booking as Row).content)?.focus ?? null;
  const at = now.toISOString();
  await db.execute({
    sql: `INSERT INTO deals (booking_id, stage, reason, next_step, next_at, value, monthly, playbook, lever, updated_by, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT (booking_id) DO UPDATE SET stage = excluded.stage, reason = excluded.reason, next_step = excluded.next_step,
        next_at = excluded.next_at, value = excluded.value, monthly = excluded.monthly, updated_by = excluded.updated_by, updated_at = excluded.updated_at`,
    args: [bookingId, outcome.stage, outcome.reason, outcome.nextStep, outcome.nextAt, outcome.value, outcome.monthly, focus?.playbook ?? null, focus?.lever ?? null, userId, at, at],
  });
  if (outcome.stage === "won") await resultsStore(db, () => now).keep(bookingId);
  return true;
}

/** The outcome recorded for one booking, or null. */
export async function dealFor(db: Client, bookingId: string): Promise<Deal | null> {
  const r = (await db.execute({ sql: `${SELECT} WHERE d.booking_id = ?`, args: [bookingId] })).rows[0];
  return r ? toDeal(r as Row) : null;
}

/** An email drafted some time after a call, for the rep to send. */
export interface LaterEmail {
  /** The service a won client is offered next; null when the deal went quiet. */
  offer: string | null;
  to: string | null;
  subject: string;
  body: string;
}

/** The email drafted when this open deal went quiet, or some weeks after it was won, until the rep records what happened next. */
export async function laterEmailFor(db: Client, bookingId: string): Promise<LaterEmail | null> {
  const r = (
    await db.execute({
      sql: `SELECT l.about, l.subject, l.body, b.prospect_email FROM later_emails l JOIN bookings b ON b.id = l.booking_id
            LEFT JOIN deals d ON d.booking_id = l.booking_id LEFT JOIN follow_ups f ON f.booking_id = l.booking_id
            WHERE l.booking_id = ? AND CASE l.kind WHEN 'next_offer' THEN d.stage = 'won' ELSE f.accepted_at IS NULL AND COALESCE(d.stage, 'open') = 'open' END
              AND (d.updated_at IS NULL OR datetime(l.created_at) >= datetime(d.updated_at))`,
      args: [bookingId],
    })
  ).rows[0];
  return r ? { offer: str(r.about), to: str(r.prospect_email), subject: String(r.subject), body: String(r.body) } : null;
}

/** Every recorded deal, last changed first. */
export async function listDeals(db: Client, limit = 500): Promise<Deal[]> {
  const rows = (await db.execute({ sql: `${SELECT} ORDER BY d.updated_at DESC LIMIT ?`, args: [limit] })).rows;
  return rows.map((r) => toDeal(r as Row));
}
