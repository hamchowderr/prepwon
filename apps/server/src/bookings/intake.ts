import { type BookingHook, type DeliveryStatus } from '@prepwon/db';
import {
  type BookingEvent,
  type BookingField,
  flattenDelivery,
  guessMapping,
  type IntakeBooking,
  readDelivery,
  readerFor,
  type SignatureScheme,
  type ToolDelivery,
} from '@prepwon/domain';
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

import type { Client } from '@libsql/client';
import { z } from 'zod';

/** A booking in Prepwon's own format. Fields beyond these are kept in the payload. */
export const bookingInput = z.looseObject({
  prospectEmail: z.email(),
  prospectName: z.string().trim().min(1).max(200),
  website: z.url({ protocol: /^https?$/, hostname: z.regexes.domain }),
  /** Empty or left out for a phone or in-person call: the report is made, and no bot joins. */
  meetingUrl: z.url().or(z.literal('')).default(''),
  startAt: z.iso.datetime({ offset: true }),
  /** The scheduling tool's own id for the booking, when it sends one. */
  bookingId: z.string().trim().min(1).max(200).optional(),
});

/**
 * One key per booking, so a delivery the scheduling tool repeats is not a
 * second booking: its own booking id when it sends one, otherwise who booked,
 * which meeting and when.
 */
export function bookingKey(booking: IntakeBooking): string {
  if (booking.bookingId) return `id:${booking.bookingId}`;
  const parts = [booking.prospectEmail.toLowerCase(), booking.meetingUrl, new Date(booking.startAt).toISOString()];
  return `sha256:${createHash('sha256').update(parts.join('\n')).digest('hex')}`;
}

/** What a delivery asks for, read with the tool's ready-made reader, the saved mapping or a guess. */
export type Intake =
  | { event: Exclude<BookingEvent, 'ignored'>; booking: IntakeBooking; replaces: string | null; toolBookingId: string | null }
  | { event: 'incomplete'; missing: BookingField[]; toolBookingId: string | null }
  | { event: 'cancelled-unread'; toolBookingId: string }
  | { event: 'ignored' };

export function interpret(hook: BookingHook | null, body: unknown): Intake {
  const own = bookingInput.safeParse(body);
  if (own.success) return { event: 'created', booking: own.data, replaces: null, toolBookingId: null };
  const read = readerFor(hook?.tool)?.read(body);
  if (read) {
    // The owner's own mapping can fill what the reader could not (a form that asks differently).
    const mapped = hook?.mapping && Object.keys(hook.mapping).length ? readDelivery(body, hook.mapping) : null;
    return deliveryIntake(read, mapped?.ok ? mapped.booking : null);
  }
  const result = readDelivery(body, hook?.mapping ?? guessMapping(flattenDelivery(body)));
  return result.ok
    ? { event: 'created', booking: result.booking, replaces: null, toolBookingId: null }
    : { event: 'incomplete', missing: result.missing, toolBookingId: null };
}

/**
 * What a ready-made reader's delivery asks for. `fallback` is the booking the
 * owner's own mapping read, used when the reader could not read one.
 */
export function deliveryIntake(read: ToolDelivery, fallback: IntakeBooking | null = null): Intake {
  if (read.event === 'ignored') return { event: 'ignored' };
  if (read.result.ok) return { event: read.event, booking: read.result.booking, replaces: read.replaces, toolBookingId: read.toolBookingId };
  // A cancel needs only the tool's id: the booking it names is already stored.
  if (read.event === 'cancelled' && read.toolBookingId) return { event: 'cancelled-unread', toolBookingId: read.toolBookingId };
  if (fallback && read.event !== 'cancelled') {
    return { event: read.event, booking: { ...fallback, ...(read.toolBookingId && { bookingId: read.toolBookingId }) }, replaces: read.replaces, toolBookingId: read.toolBookingId };
  }
  return { event: 'incomplete', missing: read.result.missing, toolBookingId: read.toolBookingId };
}

const hmacHex = (secret: string, data: string) => createHmac('sha256', secret).update(data).digest('hex');

function same(a: string, b: string): boolean {
  const x = Buffer.from(a.toLowerCase());
  const y = Buffer.from(b.toLowerCase());
  return x.length === y.length && timingSafeEqual(x, y);
}

/**
 * Checks a tool's signature over the raw body. `t=…,v1=…` signatures must
 * also be recent, so a copied delivery cannot be replayed later.
 */
export function verifySignature(scheme: SignatureScheme, secret: string, header: string | null, raw: string, now: Date = new Date()): boolean {
  if (!header) return false;
  if (scheme.kind === 'hex') return same(header.trim(), hmacHex(secret, raw));
  if (scheme.kind === 'prefixed-hex') {
    const given = header.trim();
    return given.toLowerCase().startsWith(scheme.prefix) && same(given.slice(scheme.prefix.length), hmacHex(secret, raw));
  }
  const parts = new Map<string, string[]>();
  for (const piece of header.split(',')) {
    const [k, v] = piece.split('=', 2).map((s) => s.trim());
    if (k && v) parts.set(k, [...(parts.get(k) ?? []), v]);
  }
  const t = parts.get('t')?.[0];
  if (!t || !/^\d+$/.test(t) || Math.abs(now.getTime() / 1000 - Number(t)) > scheme.maxAgeSeconds) return false;
  const expected = hmacHex(secret, `${t}.${raw}`);
  return (parts.get('v1') ?? []).some((v) => same(v, expected));
}

/** Refuses a delivery whose tool signs and whose signature does not check out. Unsigned setups pass. */
export function signatureRefused(hook: BookingHook | null, headers: Headers, raw: string, now: Date = new Date()): boolean {
  const scheme = readerFor(hook?.tool)?.signature;
  if (!scheme || !hook?.signingSecret) return false;
  return !verifySignature(scheme, hook.signingSecret, headers.get(scheme.header), raw, now);
}

export type Applied = { status: DeliveryStatus; bookingId: string | null; missing: BookingField[] };

/**
 * Stores what a delivery asks for: a new booking (once per key), a move of a
 * stored booking (a known id with a new start counts as a move too), or a
 * cancel. `created` is told about each new booking, `changed` about each move
 * or cancel.
 */
export async function applyIntake(
  db: Client,
  intake: Intake,
  hooks: { created: (bookingId: string) => void; changed: (bookingId: string, change: 'moved' | 'cancelled') => void },
  now: () => Date = () => new Date(),
): Promise<Applied> {
  if (intake.event === 'ignored') return { status: 'ignored', bookingId: null, missing: [] };
  if (intake.event === 'incomplete') return { status: 'incomplete', bookingId: null, missing: intake.missing };

  const find = async (key: string) => {
    const { rows } = await db.execute({ sql: 'SELECT id, starts_at, meeting_url FROM bookings WHERE booking_key = ?', args: [key] });
    return rows[0] ? { id: String(rows[0].id), startsAt: String(rows[0].starts_at), meetingUrl: String(rows[0].meeting_url) } : null;
  };

  if (intake.event === 'cancelled' || intake.event === 'cancelled-unread') {
    const id = intake.event === 'cancelled' ? (intake.booking.bookingId ?? null) : intake.toolBookingId;
    const found = id ? await find(`id:${id}`) : intake.event === 'cancelled' ? await find(bookingKey(intake.booking)) : null;
    if (!found) return { status: 'ignored', bookingId: null, missing: [] };
    const { rowsAffected } = await db.execute({
      // A call the rep removed stays off their lists.
      sql: "UPDATE bookings SET cancelled_at = ?, hidden = CASE hidden WHEN 'removed' THEN hidden END WHERE id = ? AND cancelled_at IS NULL",
      args: [now().toISOString(), found.id],
    });
    if (rowsAffected) hooks.changed(found.id, 'cancelled');
    return { status: 'cancelled', bookingId: found.id, missing: [] };
  }

  const booking = intake.booking;
  const key = bookingKey(booking);
  const startsAt = new Date(booking.startAt).toISOString();
  const replaced = intake.replaces ? await find(`id:${intake.replaces}`) : null;
  const current = await find(key);
  // The new booking is already stored (a repeated delivery of the move): that one stands.
  const earlier = current ?? replaced;
  if (earlier) {
    // No link in the delivery keeps the stored one (the calendar invite's), so a timed re-read is not a move.
    const meetingUrl = booking.meetingUrl || earlier.meetingUrl;
    if (earlier.startsAt === startsAt && earlier.meetingUrl === meetingUrl) return { status: 'repeated', bookingId: earlier.id, missing: [] };
    await db.execute({
      sql: `UPDATE bookings SET starts_at = ?, meeting_url = ?, payload = ?, booking_key = ?,
            cancelled_at = CASE hidden WHEN 'removed' THEN cancelled_at END, hidden = CASE hidden WHEN 'removed' THEN hidden END WHERE id = ?`,
      args: [startsAt, meetingUrl, JSON.stringify(booking), key, earlier.id],
    });
    hooks.changed(earlier.id, 'moved');
    return { status: 'moved', bookingId: earlier.id, missing: [] };
  }

  // The rep's calendar may have made this booking first, from the meeting invite: the delivery fills it in.
  const at = Date.parse(booking.startAt);
  const fromCalendar = (
    await db.execute({
      sql: `SELECT id, prospect_website FROM bookings WHERE booking_key LIKE 'calendar:%' AND cancelled_at IS NULL
            AND lower(prospect_email) = ? AND starts_at BETWEEN ? AND ?`,
      args: [booking.prospectEmail.toLowerCase(), new Date(at - 120_000).toISOString(), new Date(at + 120_000).toISOString()],
    })
  ).rows[0];
  if (fromCalendar) {
    const calendarId = String(fromCalendar.id);
    await db.execute({
      // A booking tool that gives no link (Zoho, a phone call) keeps the invite's meeting link.
      sql: `UPDATE bookings SET payload = ?, prospect_website = ?, meeting_url = COALESCE(NULLIF(?, ''), meeting_url), starts_at = ?, booking_key = ? WHERE id = ?`,
      args: [JSON.stringify(booking), booking.website || null, booking.meetingUrl, startsAt, key, calendarId],
    });
    // A better website than the invite's email domain: the report is made again from it (one bot, one CRM note still).
    if ((fromCalendar.prospect_website ?? '') !== booking.website) hooks.created(calendarId);
    return { status: 'booked', bookingId: calendarId, missing: [] };
  }

  const id = await insertBooking(db, booking, key, now);
  // Lost a race with the same delivery: the first one stands.
  if (!id) return { status: 'repeated', bookingId: (await find(key))?.id ?? null, missing: [] };
  hooks.created(id);
  return { status: 'booked', bookingId: id, missing: [] };
}

/**
 * Stores a new booking under its key, or answers null when one with that key
 * exists. A booking with no website (a guest with a personal email) stores none.
 */
export async function insertBooking(db: Client, booking: IntakeBooking, key: string, now: () => Date = () => new Date()): Promise<string | null> {
  const inserted = await db.execute({
    sql: `INSERT INTO bookings (id, created_at, payload, prospect_email, prospect_website, meeting_url, starts_at, booking_key)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT (booking_key) WHERE booking_key IS NOT NULL DO NOTHING RETURNING id`,
    args: [
      crypto.randomUUID(),
      now().toISOString(),
      JSON.stringify(booking),
      booking.prospectEmail.toLowerCase(),
      booking.website || null,
      booking.meetingUrl,
      new Date(booking.startAt).toISOString(),
      key,
    ],
  });
  return inserted.rows[0] ? String(inserted.rows[0].id) : null;
}
