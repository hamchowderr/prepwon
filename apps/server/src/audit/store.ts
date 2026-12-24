import type { Client } from '@libsql/client';
import { type AuditEvidence, auditEvidence, type AuditFee, type AuditInputs, type AuditPage, type AuditService, type CallState, type Lever, NO_AUDIT_INPUTS, type Report } from '@prepwon/domain';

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

export interface Audit {
  evidence: AuditEvidence;
  inputs: AuditInputs;
  /** The page as it was last shared; null until then. */
  live: AuditPage | null;
  publishedAt: string | null;
}

/** What the org charges for an audit and the days it comes off the build. One row, or none for no fee. */
export function auditFeeStore(db: Client, now: () => Date = () => new Date()) {
  return {
    async get(): Promise<AuditFee | null> {
      const r = (await db.execute('SELECT amount, days FROM audit_fee WHERE id = 1')).rows[0];
      return r ? { amount: Number(r.amount), days: Number(r.days) } : null;
    },
    async save(fee: AuditFee | null): Promise<AuditFee | null> {
      if (!fee) await db.execute('DELETE FROM audit_fee WHERE id = 1');
      else
        await db.execute({
          sql: 'INSERT INTO audit_fee (id, amount, days, updated_at) VALUES (1, ?, ?, ?) ON CONFLICT (id) DO UPDATE SET amount = excluded.amount, days = excluded.days, updated_at = excluded.updated_at',
          args: [fee.amount, fee.days, now().toISOString()],
        });
      return fee;
    },
  };
}

/** One org's lead leak audits, one per booking, in its own database. */
export function auditStore(db: Client, now: () => Date = () => new Date()) {
  return {
    async read(bookingId: string): Promise<Audit | null> {
      const r = (await db.execute({ sql: 'SELECT evidence, inputs, live, published_at FROM audits WHERE booking_id = ?', args: [bookingId] })).rows[0];
      const evidence = parse<AuditEvidence>(r?.evidence);
      if (!r || !evidence) return null;
      return { evidence, inputs: { ...NO_AUDIT_INPUTS, ...parse<AuditInputs>(r.inputs) }, live: parse<AuditPage>(r.live), publishedAt: str(r.published_at) };
    },

    /** Copies what the page may use from the booking's report and call. What the rep added stays. False when there is no such booking. */
    async make(bookingId: string): Promise<boolean> {
      const b = (
        await db.execute({
          sql: `SELECT r.content AS report, l.state FROM bookings b LEFT JOIN reports r ON r.booking_id = b.id
                LEFT JOIN calls c ON c.booking_id = b.id LEFT JOIN live_calls l ON l.id = c.id WHERE b.id = ?`,
          args: [bookingId],
        })
      ).rows[0];
      if (!b) return false;
      const at = now().toISOString();
      const evidence = auditEvidence(parse<Report>(b.report), parse<CallState>(b.state));
      await db.execute({
        sql: `INSERT INTO audits (booking_id, evidence, inputs, created_at, updated_at) VALUES (?, ?, ?, ?, ?)
              ON CONFLICT (booking_id) DO UPDATE SET evidence = excluded.evidence, updated_at = excluded.updated_at`,
        args: [bookingId, JSON.stringify(evidence), JSON.stringify(NO_AUDIT_INPUTS), at, at],
      });
      return true;
    },

    async saveInputs(bookingId: string, inputs: AuditInputs): Promise<void> {
      await db.execute({ sql: 'UPDATE audits SET inputs = ?, updated_at = ? WHERE booking_id = ?', args: [JSON.stringify(inputs), now().toISOString(), bookingId] });
    },

    /** Makes this page the one the link shows. */
    async publish(bookingId: string, page: AuditPage): Promise<void> {
      const at = now().toISOString();
      await db.execute({ sql: 'UPDATE audits SET live = ?, published_at = COALESCE(published_at, ?), updated_at = ? WHERE booking_id = ?', args: [JSON.stringify(page), at, at, bookingId] });
    },

    /** Who the page is for, by the booking and its report. */
    async to(bookingId: string): Promise<AuditPage['to']> {
      const b = (await db.execute({ sql: 'SELECT b.payload, b.prospect_email, r.content AS report FROM bookings b LEFT JOIN reports r ON r.booking_id = b.id WHERE b.id = ?', args: [bookingId] })).rows[0];
      const name = parse<{ prospectName?: string }>(b?.payload)?.prospectName ?? str(b?.prospect_email) ?? 'You';
      return { name, company: parse<Report>(b?.report)?.company.name || name };
    },

    async services(): Promise<AuditService[]> {
      const { rows } = await db.execute('SELECT id, name, does, lever, price, monthly, template_id FROM services ORDER BY name');
      return rows.map((s) => ({ id: String(s.id), name: String(s.name), does: String(s.does), lever: s.lever as Lever, price: num(s.price), monthly: num(s.monthly), templateId: str(s.template_id) }));
    },
  };
}
