import type { ControlDb } from '@prepwon/db';
import { type Line, MAX_PASTED_CHARS, parseTranscript } from '@prepwon/domain';
import { z } from 'zod';

const typedNotes = z.strictObject({
  text: z.string().trim().min(1, 'Write what was said on the call first').max(20_000, 'That is too long. Keep it under 20,000 characters'),
});
const transcriptGiven = z.strictObject({
  transcript: z.string().max(MAX_PASTED_CHARS, 'That transcript is too long. Keep it under 300,000 characters'),
  /** The speakers on the rep's side. */
  reps: z.array(z.string().max(200)).min(1, 'Pick which speaker is you').max(20),
});

/** What a rep gives about a call Prepwon did not record: notes they typed, or a transcript with their side marked. */
export type GivenCall = { typed: string } | { lines: Line[] };

export function readGivenCall(body: unknown): GivenCall | { error: string } {
  const pasted = !!body && typeof body === 'object' && 'transcript' in body;
  const parsed = (pasted ? transcriptGiven : typedNotes).safeParse(body);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? 'Write what was said on the call first' };
  if ('text' in parsed.data) return { typed: parsed.data.text };
  const { transcript, reps } = parsed.data;
  const lines = parseTranscript(transcript).map((t) => ({ ...t, rep: reps.includes(t.speaker) }));
  if (!lines.length) return { error: 'Each turn needs the name of who spoke in front of it' };
  if (!lines.some((l) => l.rep)) return { error: 'Pick which speaker is you' };
  if (lines.every((l) => l.rep)) return { error: 'The transcript also needs what the other side said' };
  return { lines };
}

/**
 * Keeps what a rep gave about a call with no recording, or one whose recording
 * failed, and says which call to write notes for. Null when its notes are
 * already there or being written, so two presses start one run.
 */
export async function saveGivenCall(
  db: Awaited<ReturnType<ControlDb['openOrgDb']>>,
  { bookingId, userId, call }: { bookingId: string; userId: string; call: GivenCall },
  now: () => Date = () => new Date(),
): Promise<string | null> {
  const at = now().toISOString();
  const last = (await db.execute({ sql: 'SELECT id FROM call_notes WHERE booking_id = ? ORDER BY updated_at DESC LIMIT 1', args: [bookingId] })).rows[0];
  const said = 'lines' in call ? { typed: null, transcript: call.lines.map((l) => `${l.speaker}: ${l.text}`).join('\n'), lines: JSON.stringify(call.lines) } : { typed: call.typed, transcript: null, lines: null };
  const { rows } = last
    ? await db.execute({
        sql: `UPDATE call_notes SET typed = ?, transcript = coalesce(?, transcript), lines = coalesce(?, lines), notes = NULL, follow_up = NULL, review = NULL, review_status = NULL, status = 'writing', error = NULL, updated_at = ?
              WHERE id = ? AND status = 'failed' RETURNING id`,
        args: [said.typed, said.transcript, said.lines, at, String(last.id)],
      })
    : await db.execute({
        sql: `INSERT INTO call_notes (id, source, booking_id, user_id, bot_id, status, typed, transcript, lines, created_at, updated_at)
              VALUES (?, 'booking', ?, ?, '', 'writing', ?, ?, ?, ?, ?) ON CONFLICT (id) DO NOTHING RETURNING id`,
        args: [`typed-${bookingId}`, bookingId, userId, said.typed, said.transcript, said.lines, at, at],
      });
  return rows[0] ? String(rows[0].id) : null;
}
