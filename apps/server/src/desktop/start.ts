import { createHash, randomBytes, randomUUID } from 'node:crypto';

import { SOUND_SOURCES, type SoundSource } from '@prepwon/domain';
import type { RecallClient } from '@prepwon/meetings';
import { z } from 'zod';

import { type DesktopRecording, desktopRecordings, type RecordingDeps } from './recordings.ts';
import type { UsageMeter } from '../usage/caps.ts';

/** `id` is the app's own, one per call it notices: asking again with it gives the same recording. */
export const startRecordingInput = z.strictObject({ id: z.uuid(), bookingId: z.string().min(1).max(128).optional(), chatNote: z.boolean().default(false), source: z.enum(SOUND_SOURCES).optional() });

/** What the meeting's chat says, in the rep's name, when a recording starts. */
export const CHAT_NOTE = "I'm recording this call with Prepwon, so I can listen instead of taking notes.";

export interface StartDeps extends Pick<RecordingDeps, 'control' | 'now'> {
  recall: Pick<RecallClient, 'createSdkUpload' | 'getSdkUpload'>;
  /** The server's public URL, for the live speech. */
  publicUrl: string;
  usage?: Pick<UsageMeter, 'check'>;
}

interface Wanted {
  bookingId?: string;
  chatNote?: boolean;
  /** Set when the rep started it without a meeting Recall noticed. */
  source?: SoundSource;
}

export type StartResult =
  /** `callId` opens the call's live view; `uploadToken` is all the app needs to record. */
  { ok: true; id: string; callId: string; uploadToken: string } | { ok: false; error: 'not_found' | 'over' | 'cap' | 'recall'; message?: string };

/** The id a recording's live view and notes go by: its booking's call, so a second recording carries on where the first stopped. */
export async function recordedCall(control: RecordingDeps['control'], orgId: string, { id, bookingId }: Pick<DesktopRecording, 'id' | 'bookingId'>, now: () => Date): Promise<string> {
  if (!bookingId) return id;
  const db = await control.openOrgDb(orgId);
  await db.execute({
    sql: `INSERT INTO calls (id, booking_id, status, note, created_at) VALUES (?, ?, 'no_bot', 'Recorded on a computer.', ?) ON CONFLICT (booking_id) DO NOTHING`,
    args: [randomUUID(), bookingId, now().toISOString()],
  });
  return String((await db.execute({ sql: 'SELECT id FROM calls WHERE booking_id = ?', args: [bookingId] })).rows[0]!.id);
}

/** Lets a rep's app record a call. The Recall key stays here: the app gets a token for this one recording. */
export function recordingStarter({ control, recall, publicUrl, usage, now = () => new Date() }: StartDeps) {
  const recordings = desktopRecordings({ control, now });
  const starting = new Map<string, Promise<StartResult>>();

  const callOf = (orgId: string, id: string, bookingId: string | null) => recordedCall(control, orgId, { id, bookingId }, now);

  async function again(orgId: string, r: DesktopRecording): Promise<StartResult> {
    if (r.status !== 'waiting') return { ok: false, error: 'over', message: 'This recording already started.' };
    const { upload_token } = await recall.getSdkUpload(r.uploadId!);
    return { ok: true, id: r.id, callId: await callOf(orgId, r.id, r.bookingId), uploadToken: upload_token };
  }

  async function make(orgId: string, userId: string, id: string, { bookingId, chatNote, source }: Wanted): Promise<StartResult> {
    const known = await recordings.get(orgId, id);
    if (known && known.userId !== userId) return { ok: false, error: 'not_found' };
    if (known?.uploadId) return again(orgId, known);
    // The server stopped between saving this one and hearing from Recall: start it over.
    if (known) await recordings.drop(orgId, id);

    const db = await control.openOrgDb(orgId);
    if (bookingId && !(await db.execute({ sql: 'SELECT 1 FROM bookings WHERE id = ?', args: [bookingId] })).rows.length) return { ok: false, error: 'not_found' };
    const cap = await usage?.check(orgId, 'bot_minutes');
    if (cap) return { ok: false, error: 'cap', message: cap.message };

    const secret = randomBytes(24).toString('base64url');
    await recordings.add(orgId, { id, userId, bookingId, source, hookSecret: createHash('sha256').update(secret).digest('hex') });
    const callId = await callOf(orgId, id, bookingId ?? null);
    try {
      const upload = await recall.createSdkUpload({
        transcriptWebhookUrl: `${publicUrl}/orgs/${orgId}/calls/${callId}/transcript?token=${secret}${source ? `&source=${source}` : ''}`,
        soundOnly: source !== undefined,
        ...(chatNote && { chatMessage: CHAT_NOTE }),
        metadata: { org: orgId, call: callId, recording: id, user: userId, ...(bookingId && { booking: bookingId }) },
      });
      await recordings.setUpload(orgId, id, upload.id);
      return { ok: true, id, callId, uploadToken: upload.upload_token };
    } catch (error) {
      await recordings.drop(orgId, id);
      throw error;
    }
  }

  return async (orgId: string, userId: string, id: string, wanted: Wanted = {}): Promise<StartResult> => {
    // A second press while the first is on its way waits for it, and gets the same answer.
    const key = `${orgId}/${userId}/${id}`;
    let run = starting.get(key);
    if (!run) {
      run = make(orgId, userId, id, wanted).catch((error: unknown): StartResult => {
        console.warn(`[DESKTOP] recording not started for ${orgId}: ${error instanceof Error ? error.message : String(error)}`);
        return { ok: false, error: 'recall', message: 'The recording could not start. Try again.' };
      });
      starting.set(key, run);
      void run.finally(() => starting.delete(key));
    }
    return run;
  };
}
