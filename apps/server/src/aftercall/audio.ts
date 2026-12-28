import type { ControlDb } from '@prepwon/db';
import { speakersIn, transcriptText } from '@prepwon/domain';
import type { transcribeAudio } from '@prepwon/models';

import type { UsageMeter } from '../usage/caps.ts';

/** About an hour of a call at the quality phones and meeting tools save. */
export const MAX_AUDIO_BYTES = 60 * 1024 * 1024;
/** A proxy closes a connection that stays silent this long. */
const PING_MS = 15_000;
const TIMEOUT_MS = 10 * 60_000;

const UNREADABLE = 'That file could not be read. Use an MP3, M4A, WAV or MP4 file of the call.';
const TOO_LARGE = 'That file is over 60 MB. Save it as an MP3 or M4A to make it smaller.';

export interface CallAudioHandlers {
  /**
   * Reads an audio file of a call Prepwon did not record: the body is the file
   * and the answer its transcript, `{ transcript }`, or `{ error, message }`
   * when it can't be read. Neither is kept: the rep marks which speaker is
   * them, and sends the transcript to the notes route.
   */
  callAudio(request: Request, orgId: string, bookingId: string): Promise<Response>;
}

export interface CallAudioDeps {
  control: ControlDb;
  /** Lets members write. */
  access: (request: Request, orgId: string) => Promise<{ method: string } | { error: Response }>;
  transcribe?: typeof transcribeAudio;
  usage?: Pick<UsageMeter, 'check' | 'add'>;
}

const json = (body: unknown, status = 200) => Response.json(body, { status });

/** The body, or null once it is larger than the limit. */
async function readFile(request: Request): Promise<Uint8Array | null> {
  if (Number(request.headers.get('content-length')) > MAX_AUDIO_BYTES) return null;
  const parts: Uint8Array[] = [];
  let size = 0;
  for await (const part of request.body ?? []) {
    size += part.byteLength;
    if (size > MAX_AUDIO_BYTES) return null;
    parts.push(part);
  }
  return Buffer.concat(parts);
}

export function createCallAudioHandlers({ control, access, transcribe, usage }: CallAudioDeps): CallAudioHandlers {
  /** One file at a time for each company: each is held in memory while it is read. */
  const reading = new Set<string>();
  return {
    async callAudio(request, orgId, bookingId) {
      const a = await access(request, orgId);
      if ('error' in a) return a.error;
      if (a.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
      if (!transcribe) return json({ error: 'unavailable', message: 'Reading recordings is not set up on this server.' }, 503);
      const db = await control.openOrgDb(orgId);
      const row = (await db.execute({ sql: 'SELECT (SELECT status FROM call_notes WHERE booking_id = b.id ORDER BY updated_at DESC LIMIT 1) AS notes FROM bookings b WHERE b.id = ?', args: [bookingId] })).rows[0];
      if (!row) return json({ error: 'not_found' }, 404);
      if (row.notes != null && row.notes !== 'failed') return json({ error: 'exists', message: 'This call already has notes.' }, 409);
      const cap = await usage?.check(orgId, 'bot_minutes');
      if (cap) return json({ error: 'limit', message: `Your company used its ${Math.round(cap.limit).toLocaleString('en-US')} notetaker minutes for this month. You can still paste a transcript.` }, 409);
      if (reading.has(orgId)) return json({ error: 'busy', message: 'Another recording is being read. Try again when it is done.' }, 409);
      reading.add(orgId);
      let file: Uint8Array | null;
      try {
        file = await readFile(request);
      } catch {
        reading.delete(orgId);
        return json({ error: 'invalid', message: 'The file did not arrive whole. Try again.' }, 400);
      }
      if (!file?.byteLength) {
        reading.delete(orgId);
        return file ? json({ error: 'invalid', message: UNREADABLE }, 400) : json({ error: 'too_large', message: TOO_LARGE }, 413);
      }

      const read = async () => {
        try {
          const { turns, seconds } = await transcribe(file, { signal: AbortSignal.timeout(TIMEOUT_MS) });
          await usage?.add(orgId, 'bot_minutes', seconds / 60);
          if (speakersIn(turns).length < 2) return { error: 'invalid', message: turns.length ? 'Only one voice was heard in that recording.' : 'Nobody was heard speaking in that recording.' };
          return { transcript: transcriptText(turns) };
        } catch (error) {
          console.warn(`[AFTER-CALL] audio not read for ${bookingId}: ${error instanceof Error ? error.message : String(error)}`);
          return { error: 'invalid', message: UNREADABLE };
        } finally {
          reading.delete(orgId);
        }
      };
      // An hour of talk takes a while to read: blank lines, which JSON ignores, keep the connection open.
      let ping: ReturnType<typeof setInterval>;
      const body = new ReadableStream<Uint8Array>({
        async start(controller) {
          const send = (text: string) => controller.enqueue(new TextEncoder().encode(text));
          ping = setInterval(() => send('\n'), PING_MS);
          const answer = await read();
          clearInterval(ping);
          try {
            send(JSON.stringify(answer));
            controller.close();
          } catch {
            // The rep closed the page.
          }
        },
        cancel: () => clearInterval(ping),
      });
      return new Response(body, { headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
    },
  };
}
