import { nobodyElseJoined, noNotesText } from '../aftercall/missed.ts';
import type { AfterCallEventDeps, RecallArtifactEvent } from '../aftercall/events.ts';
import { notesLink } from '../aftercall/workflow.ts';
import { moveRecording, type MoveResult } from './move.ts';
import { SAME_CALL_MS } from './parts.ts';
import { type DesktopRecording, desktopRecordings, isGoing } from './recordings.ts';
import { recordedCall } from './start.ts';

/** Recall's events for a recording made on a computer. https://docs.recall.ai/docs/desktop-recording-sdk-webhooks */
export const DESKTOP_EVENTS = ['sdk_upload.recording_started', 'sdk_upload.recording_ended', 'sdk_upload.complete', 'sdk_upload.failed'] as const;

/** saved: whole at Recall, notes on the way. no_notes: it is kept, but gave no notes. */
type SaveState = 'saving' | 'saved' | 'ready' | 'no_notes' | 'lost';
const UNSAVED: readonly DesktopRecording['status'][] = ['waiting', 'recording', 'saving'];

const NOT_SAVED = 'The recording on your computer did not reach Prepwon, so your call has no notes.';
const NOT_TRANSCRIBED = 'The recording of your call could not be transcribed, so it has no notes.';
const PART_LOST = 'Part of the recording of your call was lost, so its notes leave that part out.';

/**
 * Computer recordings, from Recall's events to the same after-call workflow a
 * bot's recording starts. A finished upload asks for a full transcript, whose
 * metadata names the recording, because its events name no bot. When a call has
 * several recordings, the notes wait for all of them; one that comes after the
 * notes were written writes them again from everything.
 */
export function desktopEvents(deps: AfterCallEventDeps) {
  const { control, recall, notify } = deps;
  const now = deps.now ?? (() => new Date());
  const recordings = desktopRecordings({ control, usage: deps.usage, now });
  /** One run at a time for each call: two recordings can finish together. */
  const turns = new Map<string, Promise<void>>();

  /** The recordings of the same call, this one included. */
  async function ofCall(orgId: string, r: DesktopRecording): Promise<DesktopRecording[]> {
    // One whose start was never heard of counts as the same call.
    const apart = (x: DesktopRecording) => (x.startedAt && r.startedAt ? Math.abs(Date.parse(x.startedAt) - Date.parse(r.startedAt)) : 0);
    if (!r.bookingId) return [(await recordings.get(orgId, r.id)) ?? r];
    return (await recordings.ofBooking(orgId, r.bookingId)).filter((x) => apart(x) < SAME_CALL_MS);
  }

  /** Writes the notes once no recording of the call is still going. */
  async function settle(orgId: string, callId: string, r: DesktopRecording): Promise<void> {
    const all = await ofCall(orgId, r);
    if (all.some(isGoing) || !(await recordings.note(orgId, all.map((x) => x.id)))) return;
    const db = await control.openOrgDb(orgId);
    // What the rep typed themselves stays. A bot's own recording keeps its place as the first.
    const { rows } = await db.execute({
      sql: `UPDATE call_notes SET status = 'writing', transcript = NULL, lines = NULL, notes = NULL, follow_up = NULL, review = NULL, review_status = NULL, error = NULL, recording_deleted_at = NULL,
              recording_id = CASE WHEN transcript_id IS NULL THEN ? ELSE recording_id END, updated_at = ?
            WHERE id = ? AND typed IS NULL RETURNING id`,
      args: [all.find((x) => x.recordingId)?.recordingId ?? null, now().toISOString(), callId],
    });
    if (rows[0]) await deps.start(orgId, callId);
  }

  async function inTurn(callId: string, run: () => Promise<void>): Promise<void> {
    const turn = (turns.get(callId) ?? Promise.resolve()).catch(() => {}).then(run);
    turns.set(callId, turn);
    try {
      await turn;
    } finally {
      if (turns.get(callId) === turn) turns.delete(callId);
    }
  }

  async function uploaded(orgId: string, r: DesktopRecording): Promise<void> {
    const db = await control.openOrgDb(orgId);
    const callId = await recordedCall(control, orgId, r, now);
    const at = now().toISOString();
    await db.execute({
      sql: `INSERT INTO call_notes (id, source, booking_id, user_id, bot_id, recording_id, status, created_at, updated_at)
            VALUES (?, ?, ?, ?, '', ?, 'transcribing', ?, ?)
            ON CONFLICT (id) DO UPDATE SET status = CASE WHEN status = 'failed' AND typed IS NULL THEN 'transcribing' ELSE status END, recording_id = coalesce(recording_id, excluded.recording_id), updated_at = excluded.updated_at`,
      args: [callId, r.bookingId ? 'booking' : 'calendar', r.bookingId, r.userId, r.recordingId, at, at],
    });
    if (r.bookingId) {
      // The rep asked the other side before they started one themselves, so they were there.
      const alone = !r.source && await nobodyElseJoined(deps, orgId, r.bookingId, r.recordingId!);
      // The prospect came if they are in any of the call's recordings.
      await db.execute({ sql: `UPDATE call_notes SET missed = ${alone ? 'coalesce(missed, 1)' : '0'} WHERE id = ?`, args: [callId] });
    }
    await recall.createTranscript(r.recordingId!, { org: orgId, recording: r.id });
  }

  /** A recording gave no words: the rep hears why, and the call's other recordings still get their notes. */
  async function lost(orgId: string, by: { id: string } | { uploadId: string }, why: string): Promise<void> {
    const r = await recordings.failed(orgId, by);
    if (!r) return;
    const callId = await recordedCall(control, orgId, r, now);
    const tell = (text: string) => notify(orgId, { userId: r.userId, kind: 'notes_failed', text, link: notesLink(r.bookingId) });
    if ((await ofCall(orgId, r)).some((x) => isGoing(x) || x.status === 'transcribed' || x.status === 'noted')) {
      await tell(PART_LOST);
      return inTurn(callId, () => settle(orgId, callId, r));
    }
    const db = await control.openOrgDb(orgId);
    const at = now().toISOString();
    const { rows } = await db.execute({
      sql: `INSERT INTO call_notes (id, source, booking_id, user_id, bot_id, status, error, created_at, updated_at) VALUES (?, ?, ?, ?, '', 'failed', ?, ?, ?)
            ON CONFLICT (id) DO UPDATE SET status = 'failed', error = excluded.error, updated_at = excluded.updated_at WHERE status IN ('transcribing', 'failed') RETURNING missed`,
      args: [callId, r.bookingId ? 'booking' : 'calendar', r.bookingId, r.userId, why, at, at],
    });
    // The call already has notes from elsewhere: only this recording is missing.
    await tell(rows[0] ? noNotesText(rows[0].missed, why) : PART_LOST);
  }

  async function finished(orgId: string, uploadId: string, recordingId: string): Promise<void> {
    const r = await recordings.uploaded(orgId, uploadId, recordingId);
    if (!r) return;
    await uploaded(orgId, r).catch(async (error: unknown) => {
      await lost(orgId, { id: r.id }, NOT_TRANSCRIBED);
      throw error;
    });
  }

  return {
    /**
     * How a recording that is over is doing, for the app of the rep who made it;
     * null when it is not theirs. Asks Recall, whose events can be late, or never
     * come when the app crashed. `giveUp`: the app waited long enough, so it counts as lost.
     */
    async check(orgId: string, userId: string, id: string, giveUp = false): Promise<{ state: SaveState } | null> {
      const saved = await recordings.get(orgId, id);
      if (!saved || saved.userId !== userId) return null;
      const { uploadId } = saved;
      if (uploadId && UNSAVED.includes(saved.status)) {
        const { status, recording_id } = await recall.getSdkUpload(uploadId);
        if (status?.code === 'complete' && recording_id) await finished(orgId, uploadId, recording_id);
        else if (status?.code === 'failed' || giveUp) {
          // A recording nothing was heard of counts as one that never began.
          await recordings.mark(orgId, uploadId, 'started', saved.startedAt ?? now().toISOString());
          await lost(orgId, { uploadId }, NOT_SAVED);
        }
      }
      const r = (await recordings.get(orgId, id))!;
      if (UNSAVED.includes(r.status)) return { state: 'saving' };
      if (r.status === 'failed') return { state: r.recordingId ? 'no_notes' : 'lost' };
      const db = await control.openOrgDb(orgId);
      const notes = (await db.execute({ sql: 'SELECT status FROM call_notes WHERE id = ?', args: [await recordedCall(control, orgId, r, now)] })).rows[0]?.status;
      return { state: notes === 'ready' ? 'ready' : notes === 'failed' ? 'no_notes' : 'saved' };
    },

    move: (orgId: string, by: { userId: string; owner: boolean }, from: string, to: string): Promise<MoveResult> => moveRecording({ ...deps, recordings, inTurn }, orgId, by, from, to),

    /** True when the event was about a computer recording, whether or not there was anything to do. */
    async handle(ev: RecallArtifactEvent): Promise<boolean> {
      const { event, data } = ev;
      const upload = (DESKTOP_EVENTS as readonly string[]).includes(event ?? '');
      const { org: orgId, recording: id } = (upload ? data?.sdk_upload?.metadata : data?.transcript?.metadata) ?? {};
      if (!upload && !id) return false;
      if (!orgId || !(await control.getOrg(orgId))) return true;

      const uploadId = data?.sdk_upload?.id;
      if (upload && uploadId) {
        const at = data?.data?.updated_at ?? now().toISOString();
        if (event === 'sdk_upload.recording_started') await recordings.mark(orgId, uploadId, 'started', at);
        else if (event === 'sdk_upload.recording_ended') await recordings.mark(orgId, uploadId, 'ended', at);
        else if (event === 'sdk_upload.failed') await lost(orgId, { uploadId }, NOT_SAVED);
        else if (data?.recording?.id) await finished(orgId, uploadId, data.recording.id);
      } else if (event === 'transcript.failed') {
        await lost(orgId, { id: id! }, NOT_TRANSCRIBED);
      } else if (event === 'transcript.done' && data?.transcript?.id) {
        const r = await recordings.transcribed(orgId, id!, data.transcript.id);
        if (r) {
          const callId = await recordedCall(control, orgId, r, now);
          await inTurn(callId, () => settle(orgId, callId, r));
        }
      }
      return true;
    },
  };
}
