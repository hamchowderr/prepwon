import { randomUUID } from 'node:crypto';

import type { Row } from '@libsql/client';
import type { ControlDb } from '@prepwon/db';
import type { SoundSource } from '@prepwon/domain';

import type { UsageMeter } from '../usage/caps.ts';

/**
 * waiting: made, nothing heard yet. saving: ended, still going up to Recall. transcribing: uploaded.
 * transcribed: its words are ready, and wait for the call's other recordings. noted: in the call's notes.
 */
type RecordingStatus = 'waiting' | 'recording' | 'saving' | 'transcribing' | 'transcribed' | 'noted' | 'failed';

/** Still going, so the call's notes wait for it. */
const GOING: readonly RecordingStatus[] = ['recording', 'saving', 'transcribing'];
export const isGoing = (r: DesktopRecording) => GOING.includes(r.status);

export interface DesktopRecording {
  id: string;
  /** Null until the rep says which call it is. */
  bookingId: string | null;
  userId: string;
  /** Recall's id for the upload; null until Recall gives one. */
  uploadId: string | null;
  status: RecordingStatus;
  startedAt: string | null;
  endedAt: string | null;
  minutes: number | null;
  /** Recall's id for the finished recording. */
  recordingId: string | null;
  /** Set when the rep started it without a meeting Recall noticed. */
  source: SoundSource | null;
}

export interface RecordingDeps {
  control: ControlDb;
  /** Computer recordings count toward the same monthly minutes as the meeting bot. */
  usage?: Pick<UsageMeter, 'add'>;
  now?: () => Date;
}

const COLUMNS = 'id, booking_id, user_id, upload_id, status, started_at, ended_at, minutes, recording_id, source';

const toRecording = (r: Row): DesktopRecording => ({
  id: String(r.id),
  bookingId: r.booking_id as string | null,
  userId: String(r.user_id),
  uploadId: r.upload_id as string | null,
  status: r.status as RecordingStatus,
  startedAt: r.started_at as string | null,
  endedAt: r.ended_at as string | null,
  minutes: r.minutes === null ? null : Number(r.minutes),
  recordingId: r.recording_id as string | null,
  source: r.source as SoundSource | null,
});

/** Calls recorded on reps' own computers, in each company's own database. */
export function desktopRecordings({ control, usage, now = () => new Date() }: RecordingDeps) {
  return {
    async add(orgId: string, by: { id?: string; userId: string; bookingId?: string; hookSecret?: string; source?: SoundSource }): Promise<string> {
      const db = await control.openOrgDb(orgId);
      const id = by.id ?? randomUUID();
      await db.execute({
        sql: "INSERT INTO desktop_recordings (id, booking_id, user_id, hook_secret, source, status, created_at) VALUES (?, ?, ?, ?, ?, 'waiting', ?)",
        args: [id, by.bookingId ?? null, by.userId, by.hookSecret ?? null, by.source ?? null, now().toISOString()],
      });
      return id;
    },

    /** Names the call a recording is of. False when it is not this company's recording. */
    async setBooking(orgId: string, id: string, bookingId: string): Promise<boolean> {
      const db = await control.openOrgDb(orgId);
      return (await db.execute({ sql: 'UPDATE desktop_recordings SET booking_id = ? WHERE id = ?', args: [bookingId, id] })).rowsAffected > 0;
    },

    async setUpload(orgId: string, id: string, uploadId: string): Promise<boolean> {
      const db = await control.openOrgDb(orgId);
      return (await db.execute({ sql: 'UPDATE desktop_recordings SET upload_id = ? WHERE id = ? AND upload_id IS NULL', args: [uploadId, id] })).rowsAffected > 0;
    },

    /**
     * Recording began or ended at `at`. Recall repeats events and can send them out of
     * order: the first time of each kind stays, and the minutes count once, when both are known.
     */
    async mark(orgId: string, uploadId: string, what: 'started' | 'ended', at: string): Promise<void> {
      const db = await control.openOrgDb(orgId);
      await db.execute({
        sql:
          what === 'started'
            ? "UPDATE desktop_recordings SET started_at = ?, status = CASE status WHEN 'waiting' THEN 'recording' ELSE status END WHERE upload_id = ? AND started_at IS NULL"
            : "UPDATE desktop_recordings SET ended_at = ?, status = CASE WHEN status IN ('waiting', 'recording') THEN 'saving' ELSE status END WHERE upload_id = ? AND ended_at IS NULL",
        args: [at, uploadId],
      });
      const { rows } = await db.execute({
        sql: `UPDATE desktop_recordings SET minutes = max(0, (julianday(ended_at) - julianday(started_at)) * 1440)
              WHERE upload_id = ? AND minutes IS NULL AND started_at IS NOT NULL AND ended_at IS NOT NULL RETURNING minutes`,
        args: [uploadId],
      });
      if (rows[0]) await usage?.add(orgId, 'bot_minutes', Number(rows[0].minutes));
    },

    async get(orgId: string, id: string): Promise<DesktopRecording | null> {
      const db = await control.openOrgDb(orgId);
      const r = (await db.execute({ sql: `SELECT ${COLUMNS} FROM desktop_recordings WHERE id = ?`, args: [id] })).rows[0];
      return r ? toRecording(r) : null;
    },

    /** The upload is whole at Recall. Null when that is already known, so a repeated event does nothing. */
    async uploaded(orgId: string, uploadId: string, recordingId: string): Promise<DesktopRecording | null> {
      const db = await control.openOrgDb(orgId);
      const { rows } = await db.execute({
        sql: `UPDATE desktop_recordings SET recording_id = ?, status = 'transcribing' WHERE upload_id = ? AND recording_id IS NULL RETURNING ${COLUMNS}`,
        args: [recordingId, uploadId],
      });
      return rows[0] ? toRecording(rows[0]) : null;
    },

    /** Its transcript is ready. Null when that is already known. */
    async transcribed(orgId: string, id: string, transcriptId: string): Promise<DesktopRecording | null> {
      const db = await control.openOrgDb(orgId);
      const { rows } = await db.execute({
        sql: `UPDATE desktop_recordings SET transcript_id = ?, status = 'transcribed' WHERE id = ? AND status = 'transcribing' RETURNING ${COLUMNS}`,
        args: [transcriptId, id],
      });
      return rows[0] ? toRecording(rows[0]) : null;
    },

    /** It gives no words. Null when it already failed, already gave them, or never started. */
    async failed(orgId: string, by: { id: string } | { uploadId: string }): Promise<DesktopRecording | null> {
      const db = await control.openOrgDb(orgId);
      const { rows } = await db.execute({
        sql: `UPDATE desktop_recordings SET status = 'failed' WHERE ${'id' in by ? 'id' : 'upload_id'} = ? AND status IN ('recording', 'saving', 'transcribing') RETURNING ${COLUMNS}`,
        args: ['id' in by ? by.id : by.uploadId],
      });
      return rows[0] ? toRecording(rows[0]) : null;
    },

    /** Puts these in the call's notes. True when one of them was not in yet. */
    async note(orgId: string, ids: string[]): Promise<boolean> {
      const db = await control.openOrgDb(orgId);
      return (await db.execute({ sql: "UPDATE desktop_recordings SET status = 'noted' WHERE status = 'transcribed' AND id IN (SELECT value FROM json_each(?))", args: [JSON.stringify(ids)] })).rowsAffected > 0;
    },

    /** Forgets a recording Recall never made an upload for. */
    async drop(orgId: string, id: string): Promise<void> {
      const db = await control.openOrgDb(orgId);
      await db.execute({ sql: 'DELETE FROM desktop_recordings WHERE id = ? AND upload_id IS NULL', args: [id] });
    },

    /** A call's recordings, oldest first. */
    async ofBooking(orgId: string, bookingId: string): Promise<DesktopRecording[]> {
      const db = await control.openOrgDb(orgId);
      const { rows } = await db.execute({ sql: `SELECT ${COLUMNS} FROM desktop_recordings WHERE booking_id = ? ORDER BY created_at, rowid`, args: [bookingId] });
      return rows.map(toRecording);
    },
  };
}
