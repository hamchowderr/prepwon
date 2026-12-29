import type { Client } from '@libsql/client';

/** A booked call, as the rep's calendar gives it. */
export interface NewBooking {
  /** Empty when the rep only gave a name. */
  prospectEmail: string;
  prospectName: string;
  /** Empty for a guest with a personal email whose invite names no website. */
  website: string;
  /** Empty for a phone or in-person call: the report is made, and no bot joins. */
  meetingUrl: string;
  startAt: string;
}

/**
 * Stores a new booking under its key, or answers null when one with that key
 * exists. A booking with no website (a guest with a personal email) stores none.
 */
export async function insertBooking(db: Client, booking: NewBooking, key: string, now: () => Date = () => new Date()): Promise<string | null> {
  const inserted = await db.execute({
    sql: `INSERT INTO bookings (id, created_at, payload, prospect_email, prospect_website, meeting_url, starts_at, booking_key)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT (booking_key) WHERE booking_key IS NOT NULL DO NOTHING RETURNING id`,
    args: [
      crypto.randomUUID(),
      now().toISOString(),
      JSON.stringify(booking),
      booking.prospectEmail.toLowerCase() || null,
      booking.website || null,
      booking.meetingUrl,
      new Date(booking.startAt).toISOString(),
      key,
    ],
  });
  return inserted.rows[0] ? String(inserted.rows[0].id) : null;
}
