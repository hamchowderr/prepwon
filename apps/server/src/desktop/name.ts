import type { ControlDb } from '@prepwon/db';
import { z } from 'zod';

import { insertBooking } from '../bookings/insert.ts';
import { desktopRecordings } from './recordings.ts';

export const nameRecordingInput = z.strictObject({ name: z.string().trim().min(1).max(120), email: z.union([z.literal(''), z.email().max(254)]).default('') });

/**
 * Says who a recording with no booking was with. The call then exists like a
 * booked one, at the time it was recorded, and its live view and notes move to it.
 * Answers the call's booking, or null when the recording is not this rep's to name.
 * Naming it again changes nothing.
 */
export async function nameRecording(control: ControlDb, orgId: string, userId: string, id: string, who: z.infer<typeof nameRecordingInput>, now = new Date()): Promise<string | null> {
  const recordings = desktopRecordings({ control });
  const recording = await recordings.get(orgId, id);
  if (!recording || recording.userId !== userId) return null;
  if (recording.bookingId) return recording.bookingId;
  const db = await control.openOrgDb(orgId);
  const key = `recording:${id}`;
  const at = now.toISOString();
  const made = await insertBooking(db, { prospectName: who.name, prospectEmail: who.email, website: '', meetingUrl: '', startAt: recording.startedAt ?? at }, key, () => now);
  const bookingId = made ?? String((await db.execute({ sql: 'SELECT id FROM bookings WHERE booking_key = ?', args: [key] })).rows[0]!.id);
  // The live view and the notes already go by the recording's own id, so the call keeps it.
  await db.batch(
    [
      { sql: "UPDATE bookings SET record_by = 'computer' WHERE id = ?", args: [bookingId] },
      { sql: "INSERT INTO calls (id, booking_id, status, note, created_at) VALUES (?, ?, 'no_bot', 'Recorded on a computer.', ?) ON CONFLICT DO NOTHING", args: [id, bookingId, at] },
      { sql: "UPDATE call_notes SET booking_id = ?, source = 'booking' WHERE id = ?", args: [bookingId, id] },
    ],
    'write',
  );
  // Last, so one cut off half way is finished by asking again.
  await recordings.setBooking(orgId, id, bookingId);
  return bookingId;
}
