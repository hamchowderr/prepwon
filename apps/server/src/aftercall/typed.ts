import type { ControlDb } from '@prepwon/db';
import { z } from 'zod';

/** What a rep may type about one call. */
export const typedNotesInput = z.strictObject({
  text: z.string().trim().min(1, 'Write what was said on the call first').max(20_000, 'That is too long. Keep it under 20,000 characters'),
});

/**
 * Keeps what the rep typed about a call with no recording, or one whose
 * recording failed, and says which call to write notes for. Null when its
 * notes are already there or being written, so two presses start one run.
 */
export async function saveTypedNotes(
  db: Awaited<ReturnType<ControlDb['openOrgDb']>>,
  { bookingId, userId, text }: { bookingId: string; userId: string; text: string },
  now: () => Date = () => new Date(),
): Promise<string | null> {
  const at = now().toISOString();
  const last = (await db.execute({ sql: 'SELECT id, status FROM call_notes WHERE booking_id = ? ORDER BY updated_at DESC LIMIT 1', args: [bookingId] })).rows[0];
  const { rows } = last
    ? await db.execute({
        sql: "UPDATE call_notes SET typed = ?, notes = NULL, follow_up = NULL, status = 'writing', error = NULL, updated_at = ? WHERE id = ? AND status = 'failed' RETURNING id",
        args: [text, at, String(last.id)],
      })
    : await db.execute({
        sql: `INSERT INTO call_notes (id, source, booking_id, user_id, bot_id, status, typed, created_at, updated_at)
              VALUES (?, 'booking', ?, ?, '', 'writing', ?, ?, ?) ON CONFLICT (id) DO NOTHING RETURNING id`,
        args: [`typed-${bookingId}`, bookingId, userId, text, at, at],
      });
  return rows[0] ? String(rows[0].id) : null;
}
