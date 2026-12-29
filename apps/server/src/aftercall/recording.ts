import type { ControlDb } from '@prepwon/db';
import { type RecallClient, RecallError } from '@prepwon/meetings';

import { callParts } from '../desktop/parts.ts';

export interface CallRecordingHandlers {
  /**
   * A booked call's recording, which stays with Recall: GET answers an address
   * that plays it for a while, for anyone who can open the report, and `parts`
   * when recording stopped and started again; DELETE
   * removes it from Recall for good, for an owner.
   */
  callRecording(request: Request, orgId: string, bookingId: string): Promise<Response>;
}

export interface CallRecordingDeps {
  control: ControlDb;
  /** Lets members read and owners write. */
  access: (request: Request, orgId: string) => Promise<{ method: string } | { error: Response }>;
  recordings?: Pick<RecallClient, 'getRecording' | 'deleteRecording'> | null;
  now?: () => Date;
}

const json = (body: unknown, status = 200) => Response.json(body, { status });
/** Recall has nothing under this id any more. */
const gone = (error: unknown) => error instanceof RecallError && error.status === 404;

export function createCallRecordingHandlers({ control, access, recordings, now = () => new Date() }: CallRecordingDeps): CallRecordingHandlers {
  return {
    async callRecording(request, orgId, bookingId) {
      const a = await access(request, orgId);
      if ('error' in a) return a.error;
      if (a.method !== 'GET' && a.method !== 'DELETE') return json({ error: 'method_not_allowed' }, 405);
      const db = await control.openOrgDb(orgId);
      // The newest call of the booking, which is the one its page shows.
      const call = (await db.execute({ sql: 'SELECT id, recording_id, recording_deleted_at FROM call_notes WHERE booking_id = ? ORDER BY updated_at DESC LIMIT 1', args: [bookingId] })).rows[0];
      if (call?.recording_id == null) return json({ error: 'not_found' }, 404);
      if (call.recording_deleted_at != null) return json({ state: 'deleted' });
      if (!recordings) return json({ error: 'unavailable', message: 'Recordings are not set up on this server' }, 503);
      const parts = (await callParts(db, String(call.id))).flatMap((p) => (p.recordingId ? [{ id: p.recordingId, from: p.from }] : []));
      try {
        if (a.method === 'DELETE') {
          for (const { id } of parts)
            await recordings.deleteRecording(id).catch((error: unknown) => {
              if (!gone(error)) throw error;
            });
          await db.execute({ sql: 'UPDATE call_notes SET recording_deleted_at = ? WHERE id = ?', args: [now().toISOString(), String(call.id)] });
          return new Response(null, { status: 204 });
        }
        const found = await Promise.all(
          parts.map(async ({ id, from }) => {
            const kept = await recordings.getRecording(id).catch((error: unknown) => {
              if (gone(error)) return null;
              throw error;
            });
            const url = kept?.media_shortcuts?.audio_mixed?.data?.download_url ?? kept?.media_shortcuts?.video_mixed?.data?.download_url;
            return url ? [{ url, from }] : [];
          }),
        );
        // The transcript's times count from the start of the first recording.
        const playable = found.flat();
        const first = playable[0];
        if (!first) return json({ state: 'failed' });
        return json({ state: 'ready', url: first.url, offset: first.from, ...(playable.length > 1 && { parts: playable }) });
      } catch (error) {
        console.error(`[AFTER-CALL] recording not reached for ${bookingId}: ${error instanceof Error ? error.message : String(error)}`);
        return json({ error: 'unavailable', message: 'The recording could not be reached' }, 502);
      }
    },
  };
}
