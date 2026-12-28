import { createHash, randomBytes, randomUUID } from 'node:crypto';

import { type ControlDb, orgLibrary } from '@prepwon/db';
import {
  industryOwner,
  type Line,
  matchPlaybook,
  MAX_PRACTICE_SECONDS,
  MIN_REVIEW_SECONDS,
  PRACTICE_INDUSTRIES,
  PRACTICE_MANNERS,
  PRACTICE_VOICE_AGENT,
  type PracticeBrief,
  practiceOpening,
  type PracticeOwner,
  practiceOwner,
  practiceProgress,
  practicePrompt,
  type PracticeReview,
  practiceReview,
  type PracticeTranscript,
  PROGRESS_CALLS,
  type Report,
} from '@prepwon/domain';
import { withModelMeter } from '@prepwon/models';
import { AccessToken, RoomAgentDispatch, RoomConfiguration, TokenVerifier, TrackSource } from 'livekit-server-sdk';
import { z } from 'zod';

import type { UsageMeter } from '../usage/caps.ts';
import type { PracticeAudio } from './audio.ts';
import { findInPractice, type PracticeReader } from './review.ts';

/**
 * Practice calls: before a real call, a rep talks to an AI playing the owner in
 * a LiveKit room. Starting a call gives the browser a token for a new room. The
 * voice worker (`apps/voice`) joins that room and asks this server who to play,
 * so the browser never holds the owner's instructions.
 */
export interface PracticeConfig {
  /** The LiveKit project, `wss://...`. */
  url: string;
  apiKey: string;
  /** Signs the rep's room tokens and, in the voice worker, its requests to this server. */
  apiSecret: string;
}

/** LIVEKIT_URL, LIVEKIT_API_KEY and LIVEKIT_API_SECRET. Null, and so off, unless all three are set. */
export function practiceFromEnv(env: NodeJS.ProcessEnv): PracticeConfig | null {
  const url = env.LIVEKIT_URL?.trim();
  const apiKey = env.LIVEKIT_API_KEY?.trim();
  const apiSecret = env.LIVEKIT_API_SECRET?.trim();
  return url && apiKey && apiSecret ? { url, apiKey, apiSecret } : null;
}

/** How long a started call's room can be joined. */
export const PRACTICE_JOIN_MS = 2 * 60_000;
export const MAX_PRACTICE_BYTES = 4 * 1024 * 1024;
/** A review still being written after this long was cut off, and can be run again. */
export const REVIEW_STUCK_MS = 2 * 60_000;

export interface PracticeHandlers {
  /** Practice for a booking: GET says whether it can start; POST starts a call and answers with a token for its room. */
  practice(request: Request, orgId: string, bookingId: string): Promise<Response>;
  /** Practice with no booking: POST `{ industry, manner }` starts a call with an owner made up for it, and also says who they are. GET answers when practice is on. */
  practiceIndustry(request: Request, orgId: string): Promise<Response>;
  /** The voice worker asks who to play in a room. Answers once per room. */
  beginPractice(request: Request): Promise<Response>;
  /** The voice worker sends the finished call. */
  finishPractice(request: Request): Promise<Response>;
  /** A call's sound, for the rep who made it or an owner: GET answers where it stands and an address that plays it, DELETE removes it for good. */
  practiceAudio(request: Request, orgId: string, practiceId: string): Promise<Response>;
  /** Runs a failed review again, for the rep who made the call or an owner. */
  rerunPracticeReview(request: Request, orgId: string, practiceId: string): Promise<Response>;
}

export interface PracticeHandlerDeps {
  control: ControlDb;
  access: (request: Request, orgId: string) => Promise<{ userId: string; method: string; role: string } | { error: Response }>;
  practice?: PracticeConfig | null;
  /** Records calls. Without it they keep their words only. */
  audio?: PracticeAudio | null;
  usage?: UsageMeter;
  /** Finds the lines a review is built from. */
  reader: PracticeReader;
  now?: () => Date;
  random?: () => number;
}

const room = z.string().min(1).max(200);
const beginning = z.object({ room });
const choice = z.object({ industry: z.enum(PRACTICE_INDUSTRIES.map((i) => i.id)), manner: z.enum(PRACTICE_MANNERS.map((m) => m.id)) });
const finished = z.object({
  room,
  seconds: z.number().nonnegative(),
  endReason: z.string().max(200).nullable(),
  lines: z.array(z.object({ rep: z.boolean(), text: z.string(), at: z.number().nonnegative() })),
}) satisfies z.ZodType<PracticeTranscript>;

const json = (body: unknown, status = 200) => Response.json(body, { status });
const hash = (roomName: string) => createHash('sha256').update(roomName).digest('hex');

/** The spoken lines, in the shape a live call's transcript has. */
const linesOf = (lines: PracticeTranscript['lines'], owner: PracticeOwner): Line[] =>
  lines.flatMap(({ rep, text, at }) => (text.trim() ? [{ speaker: rep ? 'You' : owner.name, text: text.trim(), at, rep }] : []));

/** A token for one rep to talk in one new room, which also brings the voice worker there. */
function roomToken(practice: PracticeConfig, roomName: string, userId: string): Promise<string> {
  const token = new AccessToken(practice.apiKey, practice.apiSecret, { identity: userId, ttl: PRACTICE_JOIN_MS / 1000 });
  token.addGrant({ roomJoin: true, room: roomName, canSubscribe: true, canPublish: true, canPublishSources: [TrackSource.MICROPHONE], canPublishData: false });
  token.roomConfig = new RoomConfiguration({ agents: [new RoomAgentDispatch({ agentName: PRACTICE_VOICE_AGENT })] });
  return token.toJwt();
}

export function createPracticeHandlers({ control, access, practice, audio, usage, reader, now = () => new Date(), random }: PracticeHandlerDeps): PracticeHandlers {
  const unavailable = () => json({ error: 'unavailable', message: 'Practice calls are not set up on this server' }, 503);

  /**
   * Reads what the voice worker sent. It signs each request with the LiveKit
   * secret over a hash of the body, the way LiveKit signs its own webhooks. A
   * rep's room token is signed with the same secret but carries no hash, so it
   * does not pass.
   */
  async function fromWorker<T>(request: Request, schema: z.ZodType<T>): Promise<{ data: T } | { error: Response }> {
    if (!practice) return { error: unavailable() };
    const body = await request.text();
    if (Buffer.byteLength(body) > MAX_PRACTICE_BYTES) return { error: json({ error: 'too_large' }, 413) };
    const token = request.headers.get('authorization')?.replace(/^Bearer /, '') ?? '';
    const claims = await new TokenVerifier(practice.apiKey, practice.apiSecret).verify(token).catch(() => null);
    if (!claims?.sha256 || claims.sha256 !== createHash('sha256').update(body).digest('base64')) return { error: json({ error: 'unauthorized' }, 401) };
    try {
      return { data: schema.parse(JSON.parse(body)) };
    } catch {
      return { error: json({ error: 'invalid' }, 400) };
    }
  }

  const fileOf = (orgId: string, id: string) => `practice/${orgId}/${id}.mp3`;

  /** Records the call. The call goes on without its sound when that fails. */
  async function record(recorder: PracticeAudio, orgId: string, id: string, roomName: string): Promise<void> {
    const recordingId = await recorder.start(roomName, fileOf(orgId, id)).catch((error: unknown) => {
      console.error(`[PRACTICE] sound not recorded for ${id}: ${error instanceof Error ? error.message : String(error)}`);
      return null;
    });
    const db = await control.openOrgDb(orgId);
    await db.execute({ sql: 'UPDATE practice_calls SET audio_status = ?, audio_id = ? WHERE id = ?', args: [recordingId ? 'recording' : 'failed', recordingId, id] });
  }

  /** Writes a finished call's review. A failure is kept on the call, so the rep can run it again. */
  async function review(orgId: string, id: string): Promise<void> {
    const db = await control.openOrgDb(orgId);
    const save = (status: 'ready' | 'failed', content: string | null) =>
      db.execute({ sql: 'UPDATE practice_calls SET review_status = ?, review = ?, reviewed_at = ? WHERE id = ?', args: [status, content, now().toISOString(), id] });
    try {
      const { rows } = await db.execute({ sql: 'SELECT owner, transcript FROM practice_calls WHERE id = ?', args: [id] });
      const owner = JSON.parse(String(rows[0]!.owner)) as PracticeOwner;
      const lines = JSON.parse(String(rows[0]!.transcript)) as Line[];
      const find = () => findInPractice(reader, owner, lines);
      const findings = await (usage ? withModelMeter(usage.model(orgId), find) : find());
      await save('ready', JSON.stringify(practiceReview(owner, lines, findings)));
    } catch (error) {
      console.error(`[PRACTICE] review failed for ${id}: ${error instanceof Error ? error.message : String(error)}`);
      await save('failed', null);
    }
  }
  const startReview = (orgId: string, id: string) =>
    void review(orgId, id).catch((error: unknown) => console.error(`[PRACTICE] review not saved for ${id}: ${error instanceof Error ? error.message : String(error)}`));

  /** Keeps the transcript and counts the minutes, once per call however often the worker sends it, then starts the review. */
  async function finish(data: PracticeTranscript): Promise<void> {
    const { rows } = await control.client.execute({ sql: 'SELECT org_id, practice_id FROM practice_links WHERE call_id = ?', args: [data.room] });
    if (!rows[0]) return;
    const orgId = String(rows[0].org_id);
    const id = String(rows[0].practice_id);
    const db = await control.openOrgDb(orgId);
    const call = await db.execute({ sql: 'SELECT owner FROM practice_calls WHERE id = ?', args: [id] });
    const owner = JSON.parse(String(call.rows[0]!.owner)) as PracticeOwner;
    const lines = linesOf(data.lines, owner);
    const seconds = Math.round(Math.min(data.seconds, MAX_PRACTICE_SECONDS + 60));
    const reviewStatus = seconds < MIN_REVIEW_SECONDS || !lines.some((l) => l.rep) ? 'short' : 'writing';
    const at = now().toISOString();
    const saved = await db.execute({
      sql: "UPDATE practice_calls SET status = 'done', transcript = ?, seconds = ?, end_reason = ?, ended_at = ?, review_status = ?, reviewed_at = ? WHERE id = ? AND status != 'done'",
      args: [JSON.stringify(lines), seconds, data.endReason, at, reviewStatus, at, id],
    });
    if (saved.rowsAffected !== 1) return;
    await usage?.add(orgId, 'practice_minutes', seconds / 60);
    if (reviewStatus === 'writing') startReview(orgId, id);
  }

  type OrgDb = Awaited<ReturnType<ControlDb['openOrgDb']>>;

  /** Answers when the company's practice minutes are used up. */
  async function capped(orgId: string): Promise<Response | null> {
    const cap = await usage?.check(orgId, 'practice_minutes');
    return cap ? json({ error: 'cap_reached', message: cap.message }, 429) : null;
  }

  /** Keeps a new call with its owner, and gives what the rep's browser needs to join its room. */
  async function open(config: PracticeConfig, db: OrgDb, { orgId, userId, bookingId, owner }: { orgId: string; userId: string; bookingId: string | null; owner: PracticeOwner }) {
    const id = randomUUID();
    const roomName = `practice-${randomBytes(32).toString('base64url')}`;
    const at = now();
    const expiresAt = new Date(at.getTime() + PRACTICE_JOIN_MS).toISOString();
    await db.execute({
      sql: "INSERT INTO practice_calls (id, booking_id, user_id, status, owner, created_at) VALUES (?, ?, ?, 'waiting', ?, ?)",
      args: [id, bookingId, userId, JSON.stringify(owner), at.toISOString()],
    });
    await control.client.batch(
      [
        { sql: 'DELETE FROM practice_links WHERE call_id IS NULL AND expires_at <= ?', args: [at.toISOString()] },
        { sql: 'INSERT INTO practice_links (code_hash, org_id, practice_id, expires_at) VALUES (?, ?, ?, ?)', args: [hash(roomName), orgId, id, expiresAt] },
      ],
      'write',
    );
    return { id, serverUrl: config.url, token: await roomToken(config, roomName, userId) };
  }

  /** The number this rep misses most in practice, for the next owner to hold back. */
  async function guarded(db: Awaited<ReturnType<ControlDb['openOrgDb']>>, userId: string): Promise<Pick<PracticeOwner, 'guarded'>> {
    const { rows } = await db.execute({
      sql: "SELECT review FROM practice_calls WHERE user_id = ? AND review_status = 'ready' ORDER BY started_at DESC LIMIT ?",
      args: [userId, PROGRESS_CALLS],
    });
    const { weakest } = practiceProgress(rows.map((r) => JSON.parse(String(r.review)) as PracticeReview));
    return weakest ? { guarded: weakest } : {};
  }

  return {
    async practice(request, orgId, bookingId) {
      const a = await access(request, orgId);
      if ('error' in a) return a.error;
      if (a.method !== 'POST' && a.method !== 'GET') return json({ error: 'method_not_allowed' }, 405);
      if (!practice) return unavailable();
      const db = await control.openOrgDb(orgId);
      const { rows } = await db.execute({
        sql: 'SELECT r.content FROM bookings b LEFT JOIN reports r ON r.booking_id = b.id WHERE b.id = ?',
        args: [bookingId],
      });
      if (!rows[0]) return json({ error: 'not_found' }, 404);
      if (a.method === 'GET') return json({ ready: rows[0].content != null, audio: Boolean(audio) });
      if (rows[0].content == null) return json({ error: 'not_ready', message: 'Practice opens once this report is ready' }, 409);
      const over = await capped(orgId);
      if (over) return over;

      const report = JSON.parse(String(rows[0].content)) as Report;
      const usual = matchPlaybook(report.industry, await orgLibrary(db).playbooks())?.numbers ?? null;
      const owner = { ...practiceOwner(report, usual, random), ...(await guarded(db, a.userId)) };
      return json(await open(practice, db, { orgId, userId: a.userId, bookingId, owner }), 201);
    },

    async practiceIndustry(request, orgId) {
      const a = await access(request, orgId);
      if ('error' in a) return a.error;
      if (a.method !== 'POST' && a.method !== 'GET') return json({ error: 'method_not_allowed' }, 405);
      if (!practice) return unavailable();
      if (a.method === 'GET') return json({ ready: true, audio: Boolean(audio) });
      const picked = choice.safeParse(await request.json().catch(() => null));
      if (!picked.success) return json({ error: 'invalid' }, 400);
      const over = await capped(orgId);
      if (over) return over;

      const { industry, manner } = picked.data;
      const db = await control.openOrgDb(orgId);
      const [playbooks, before, held] = await Promise.all([
        orgLibrary(db).playbooks(),
        db.execute({
          sql: "SELECT json_extract(owner, '$.problem.text') AS problem FROM practice_calls WHERE booking_id IS NULL AND user_id = ? AND json_extract(owner, '$.industry') = ? ORDER BY created_at DESC, rowid DESC LIMIT 1",
          args: [a.userId, PRACTICE_INDUSTRIES.find((i) => i.id === industry)!.name],
        }),
        guarded(db, a.userId),
      ]);
      const last = before.rows[0]?.problem;
      const owner: PracticeOwner = {
        ...industryOwner(industry, manner, {
          usual: playbooks.find((p) => p.templateId === industry)?.numbers,
          last: last == null ? null : String(last),
          random,
        }),
        ...held,
      };
      const { name, business } = owner;
      return json({ ...(await open(practice, db, { orgId, userId: a.userId, bookingId: null, owner })), owner: { name, business } }, 201);
    },

    async practiceAudio(request, orgId, id) {
      const a = await access(request, orgId);
      if ('error' in a) return a.error;
      if (a.method !== 'GET' && a.method !== 'DELETE') return json({ error: 'method_not_allowed' }, 405);
      const db = await control.openOrgDb(orgId);
      const { rows } = await db.execute({ sql: 'SELECT user_id, started_at, audio_status, audio_id, audio_offset FROM practice_calls WHERE id = ?', args: [id] });
      const call = rows[0];
      if (!call?.audio_status || (call.user_id !== a.userId && a.role !== 'owner')) return json({ error: 'not_found' }, 404);
      if (!audio) return unavailable();
      const file = fileOf(orgId, id);
      try {
        if (a.method === 'DELETE') {
          if (call.audio_status !== 'ready') return json({ error: 'not_ready' }, 409);
          await audio.remove(file);
          await db.execute({ sql: "UPDATE practice_calls SET audio_status = 'deleted' WHERE id = ?", args: [id] });
          return new Response(null, { status: 204 });
        }
        let state = String(call.audio_status);
        let offset = Number(call.audio_offset ?? 0);
        // LiveKit finishes the file a few seconds after the call, so it is looked for when someone wants to play it.
        if (state === 'recording') {
          const found = await audio.look(String(call.audio_id), file);
          if (found.state !== 'recording') {
            state = found.state;
            if (found.state === 'ready' && found.startedAt) offset = Math.max(0, (found.startedAt.getTime() - Date.parse(String(call.started_at))) / 1000);
            await db.execute({ sql: "UPDATE practice_calls SET audio_status = ?, audio_offset = ? WHERE id = ? AND audio_status = 'recording'", args: [state, offset, id] });
          }
        }
        return json(state === 'ready' ? { state, url: await audio.link(file), offset } : { state });
      } catch (error) {
        console.error(`[PRACTICE] sound not reached for ${id}: ${error instanceof Error ? error.message : String(error)}`);
        return json({ error: 'unavailable', message: 'The sound could not be reached' }, 502);
      }
    },

    async rerunPracticeReview(request, orgId, id) {
      const a = await access(request, orgId);
      if ('error' in a) return a.error;
      const db = await control.openOrgDb(orgId);
      const { rows } = await db.execute({ sql: 'SELECT user_id FROM practice_calls WHERE id = ?', args: [id] });
      if (!rows[0] || (rows[0].user_id !== a.userId && a.role !== 'owner')) return json({ error: 'not_found' }, 404);
      const at = now();
      const claimed = await db.execute({
        sql: "UPDATE practice_calls SET review_status = 'writing', reviewed_at = ? WHERE id = ? AND (review_status = 'failed' OR (review_status = 'writing' AND reviewed_at < ?))",
        args: [at.toISOString(), id, new Date(at.getTime() - REVIEW_STUCK_MS).toISOString()],
      });
      if (claimed.rowsAffected !== 1) return json({ error: 'not_failed' }, 409);
      startReview(orgId, id);
      return json({ ok: true }, 202);
    },

    async beginPractice(request) {
      const sent = await fromWorker(request, beginning);
      if ('error' in sent) return sent.error;
      const at = now().toISOString();
      const { rows } = await control.client.execute({
        sql: 'UPDATE practice_links SET call_id = ? WHERE code_hash = ? AND call_id IS NULL AND expires_at > ? RETURNING org_id, practice_id',
        args: [sent.data.room, hash(sent.data.room), at],
      });
      if (!rows[0]) return json({ error: 'forbidden' }, 403);
      const orgId = String(rows[0].org_id);
      const id = String(rows[0].practice_id);
      const db = await control.openOrgDb(orgId);
      const call = await db.execute({
        sql: "UPDATE practice_calls SET status = 'live', started_at = ? WHERE id = ? RETURNING owner",
        args: [at, id],
      });
      // Not waited for: the owner answers at once.
      if (audio) void record(audio, orgId, id, sent.data.room).catch((error: unknown) => console.error(`[PRACTICE] sound not saved for ${id}: ${error instanceof Error ? error.message : String(error)}`));
      const owner = JSON.parse(String(call.rows[0]!.owner)) as PracticeOwner;
      return json({ prompt: practicePrompt(owner), opening: practiceOpening(owner), voice: owner.voice ?? null } satisfies PracticeBrief);
    },

    async finishPractice(request) {
      const sent = await fromWorker(request, finished);
      if ('error' in sent) return sent.error;
      await finish(sent.data);
      return json({ ok: true });
    },
  };
}
