import type { Client } from '@libsql/client';
import { type Confirmed, NOTHING_CONFIRMED } from '@prepwon/domain';

/** What reps confirmed by phone before their calls, one row a booking. It stays in the org's own database: nothing is sent. */
export function confirmStore(db: Client, now: () => Date = () => new Date()) {
  return {
    async read(bookingId: string): Promise<Confirmed> {
      const r = (await db.execute({ sql: 'SELECT confirmed FROM confirm_calls WHERE booking_id = ?', args: [bookingId] })).rows[0];
      return r ? (JSON.parse(String(r.confirmed)) as Confirmed) : NOTHING_CONFIRMED;
    },
    /** False when the booking is not here. */
    async save(bookingId: string, confirmed: Confirmed, userId: string): Promise<boolean> {
      const r = await db.execute({
        sql: `INSERT INTO confirm_calls (booking_id, confirmed, saved_by, updated_at) SELECT id, ?, ?, ? FROM bookings WHERE id = ?
              ON CONFLICT (booking_id) DO UPDATE SET confirmed = excluded.confirmed, saved_by = excluded.saved_by, updated_at = excluded.updated_at`,
        args: [JSON.stringify(confirmed), userId, now().toISOString(), bookingId],
      });
      return r.rowsAffected > 0;
    },
  };
}
