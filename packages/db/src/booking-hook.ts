import { randomUUID } from 'node:crypto';

import type { Client } from '@libsql/client';

/**
 * An organisation's booking webhook: the booking tool it named, how that
 * tool's fields map onto a booking, and the last deliveries it sent.
 */
export interface BookingHook {
  tool: string;
  mapping: Record<string, string>;
  updatedAt: string;
}

export type DeliveryStatus = 'booked' | 'repeated' | 'incomplete';

export interface BookingDelivery {
  id: string;
  receivedAt: string;
  body: unknown;
  status: DeliveryStatus;
  bookingId: string | null;
  missing: string[];
}

/** Deliveries kept for Send A Test. */
export const KEEP_DELIVERIES = 20;

export function bookingHookStore(db: Client, now: () => Date = () => new Date()) {
  const toDelivery = (r: Record<string, unknown>): BookingDelivery => ({
    id: String(r.id),
    receivedAt: String(r.received_at),
    body: JSON.parse(String(r.body)),
    status: r.status as DeliveryStatus,
    bookingId: r.booking_id == null ? null : String(r.booking_id),
    missing: r.missing == null ? [] : (JSON.parse(String(r.missing)) as string[]),
  });

  return {
    async get(): Promise<BookingHook | null> {
      const { rows } = await db.execute('SELECT tool, mapping, updated_at FROM booking_hook WHERE id = 1');
      const r = rows[0];
      return r ? { tool: String(r.tool), mapping: JSON.parse(String(r.mapping)) as Record<string, string>, updatedAt: String(r.updated_at) } : null;
    },

    async save(tool: string, mapping: Record<string, string>): Promise<void> {
      await db.execute({
        sql: `INSERT INTO booking_hook (id, tool, mapping, updated_at) VALUES (1, ?, ?, ?)
              ON CONFLICT (id) DO UPDATE SET tool = excluded.tool, mapping = excluded.mapping, updated_at = excluded.updated_at`,
        args: [tool, JSON.stringify(mapping), now().toISOString()],
      });
    },

    /** Keeps a delivery, dropping the oldest beyond KEEP_DELIVERIES. */
    async record(body: unknown, status: DeliveryStatus, bookingId: string | null, missing: string[]): Promise<string> {
      const id = randomUUID();
      await db.batch(
        [
          {
            sql: 'INSERT INTO booking_deliveries (id, received_at, body, status, booking_id, missing) VALUES (?, ?, ?, ?, ?, ?)',
            args: [id, now().toISOString(), JSON.stringify(body), status, bookingId, missing.length ? JSON.stringify(missing) : null],
          },
          {
            sql: `DELETE FROM booking_deliveries WHERE id NOT IN (SELECT id FROM booking_deliveries ORDER BY received_at DESC, rowid DESC LIMIT ${KEEP_DELIVERIES})`,
            args: [],
          },
        ],
        'write',
      );
      return id;
    },

    async update(id: string, status: DeliveryStatus, bookingId: string | null, missing: string[]): Promise<void> {
      await db.execute({
        sql: 'UPDATE booking_deliveries SET status = ?, booking_id = ?, missing = ? WHERE id = ?',
        args: [status, bookingId, missing.length ? JSON.stringify(missing) : null, id],
      });
    },

    /** Newest first. */
    async deliveries(limit = KEEP_DELIVERIES): Promise<BookingDelivery[]> {
      const { rows } = await db.execute({ sql: 'SELECT * FROM booking_deliveries ORDER BY received_at DESC, rowid DESC LIMIT ?', args: [limit] });
      return rows.map((r) => toDelivery(r as unknown as Record<string, unknown>));
    },
  };
}

export type BookingHookStore = ReturnType<typeof bookingHookStore>;
