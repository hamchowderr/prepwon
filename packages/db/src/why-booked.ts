import type { Client } from '@libsql/client';
import type { DealStage } from '@prepwon/domain';

/** Why one owner booked, with who it was and how the call ended. */
export type WhyBooked = { bookingId: string; reason: string; edited: boolean; who: string; at: string | null; stage: DealStage | null };

const str = (v: unknown) => (typeof v === 'string' && v ? v : null);

/** What the owner said, from the call's notes, or from the live call until the notes have it. */
const SAID = `COALESCE(
  (SELECT NULLIF(json_extract(n.notes, '$.booked'), '') FROM call_notes n WHERE n.booking_id = b.id AND n.status = 'ready' ORDER BY n.updated_at DESC LIMIT 1),
  (SELECT json_extract(l.state, '$.booked.quote') FROM live_calls l
    WHERE l.id IN (SELECT id FROM calls WHERE booking_id = b.id UNION SELECT id FROM calendar_bots WHERE booking_id = b.id) ORDER BY l.updated_at DESC LIMIT 1))`;

/** Why one organisation's prospects booked, as they said it or as the rep changed it. */
export function whyBookedStore(db: Client) {
  return {
    /** Every call with a reason, the newest first. */
    async list(limit = 500): Promise<WhyBooked[]> {
      const { rows } = await db.execute({
        sql: `SELECT * FROM (
            SELECT b.id, b.starts_at, b.prospect_email, json_extract(b.payload, '$.prospectName') AS name, json_extract(r.content, '$.company.name') AS company,
              d.stage, w.booking_id AS changed, CASE WHEN w.booking_id IS NULL THEN ${SAID} ELSE w.reason END AS reason
            FROM bookings b LEFT JOIN reports r ON r.booking_id = b.id LEFT JOIN deals d ON d.booking_id = b.id LEFT JOIN why_booked w ON w.booking_id = b.id
          ) WHERE reason IS NOT NULL ORDER BY starts_at DESC, id LIMIT ?`,
        args: [limit],
      });
      return rows.map((r) => ({
        bookingId: String(r.id),
        reason: String(r.reason),
        edited: r.changed !== null,
        who: str(r.company) ?? str(r.name) ?? str(r.prospect_email) ?? 'Unnamed prospect',
        at: str(r.starts_at),
        stage: str(r.stage) as DealStage | null,
      }));
    },

    /** Changes a call's reason, or takes it off the list with null. False for a call that has none on the list. */
    async change(bookingId: string, reason: string | null, userId: string, now: Date = new Date()): Promise<boolean> {
      const { rowsAffected } = await db.execute({
        sql: `INSERT INTO why_booked (booking_id, reason, updated_by, updated_at)
            SELECT b.id, ?, ?, ? FROM bookings b LEFT JOIN why_booked w ON w.booking_id = b.id
            WHERE b.id = ? AND CASE WHEN w.booking_id IS NULL THEN ${SAID} ELSE w.reason END IS NOT NULL
          ON CONFLICT (booking_id) DO UPDATE SET reason = excluded.reason, updated_by = excluded.updated_by, updated_at = excluded.updated_at`,
        args: [reason, userId, now.toISOString(), bookingId],
      });
      return rowsAffected > 0;
    },
  };
}
