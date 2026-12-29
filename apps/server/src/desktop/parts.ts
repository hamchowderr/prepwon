import type { ControlDb } from '@prepwon/db';
import type { SoundSource } from '@prepwon/domain';

/** Recordings further apart than this are of different meetings, though the booking is the same: it was moved. */
export const SAME_CALL_MS = 12 * 60 * 60_000;

export interface CallPart {
  /** Recall's id for the recording. */
  recordingId: string | null;
  /** Null while its words are not in the notes. */
  transcriptId: string | null;
  /** Seconds from the start of the call's first recording to the start of this one. */
  from: number;
  /** Set when a rep started it without a meeting Recall noticed, and which rep. */
  source: SoundSource | null;
  userId: string | null;
}

/** A call's recordings in order: the meeting bot's, and the ones made on a rep's computer. */
export async function callParts(db: Awaited<ReturnType<ControlDb['openOrgDb']>>, callId: string): Promise<CallPart[]> {
  const row = (
    await db.execute({
      sql: 'SELECT n.booking_id, n.recording_id, n.transcript_id, coalesce(s.started_at, n.created_at) AS at FROM call_notes n LEFT JOIN bot_sessions s ON s.bot_id = n.bot_id WHERE n.id = ?',
      args: [callId],
    })
  ).rows[0];
  if (!row) return [];
  const { rows } = await db.execute({
    sql: `SELECT recording_id, CASE status WHEN 'noted' THEN transcript_id END AS transcript_id, source, user_id, coalesce(started_at, created_at) AS at
          FROM desktop_recordings WHERE ${row.booking_id === null ? 'id' : 'booking_id'} = ? AND recording_id IS NOT NULL`,
    args: [row.booking_id ?? callId],
  });
  // The notes also name the first computer recording as their own.
  const byBot = (row.recording_id ?? row.transcript_id) !== null && !rows.some((r) => r.recording_id === row.recording_id);
  const all = [...(byBot ? [row] : []), ...rows].map((r) => ({ recordingId: r.recording_id as string | null, transcriptId: r.transcript_id as string | null, source: (r.source ?? null) as SoundSource | null, userId: (r.user_id ?? null) as string | null, at: Date.parse(String(r.at)) || 0 }));
  const newest = Math.max(...all.map((p) => p.at));
  const parts = all.filter((p) => newest - p.at < SAME_CALL_MS).sort((a, b) => a.at - b.at);
  return parts.map(({ at, ...p }) => ({ ...p, from: (at - parts[0]!.at) / 1000 }));
}
