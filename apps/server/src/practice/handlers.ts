import { createHash, randomBytes, randomUUID } from 'node:crypto';

import { type ControlDb, orgLibrary } from '@prepwon/db';
import { type Line, matchPlaybook, practiceOpening, type PracticeOwner, practiceOwner, practicePrompt, practiceReview, type Report } from '@prepwon/domain';
import { withModelMeter } from '@prepwon/models';
import { SIGNATURE_HEADER, verifySignature } from '@thunderphone/sdk';
import { z } from 'zod';

import type { UsageMeter } from '../usage/caps.ts';
import { findInPractice, type PracticeReader } from './review.ts';

/**
 * Practice calls: before a real call, a rep talks to an AI playing the owner.
 * ThunderPhone runs the voice in the rep's browser. Starting a call gives the
 * browser a one-time code; ThunderPhone passes it to our webhook, which answers
 * with the owner's instructions, so the browser never holds them.
 */
export interface PracticeConfig {
  /** ThunderPhone's browser key (`pk_live_...`), in webhook mode, with only the `context` override and a 900-second limit per call. */
  publishableKey: string;
  /** The signing secrets of what ThunderPhone sends: the browser key's own and the webhook endpoint's. */
  webhookSecrets: string[];
}

/** THUNDERPHONE_PUBLISHABLE_KEY and THUNDERPHONE_WEBHOOK_SECRETS (comma-separated). Null, and so off, unless both are set. */
export function practiceFromEnv(env: NodeJS.ProcessEnv): PracticeConfig | null {
  const publishableKey = env.THUNDERPHONE_PUBLISHABLE_KEY?.trim();
  const webhookSecrets = (env.THUNDERPHONE_WEBHOOK_SECRETS ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  return publishableKey && webhookSecrets.length ? { publishableKey, webhookSecrets } : null;
}

export const THUNDERPHONE_WEBHOOK_PATH = '/practice/thunderphone';
/** How long a started call's code works. */
export const PRACTICE_CODE_MS = 2 * 60_000;
export const MAX_PRACTICE_WEBHOOK_BYTES = 4 * 1024 * 1024;
/** A shorter call has nothing worth reviewing. */
export const MIN_REVIEW_SECONDS = 60;
/** A review still being written after this long was cut off, and can be run again. */
export const REVIEW_STUCK_MS = 2 * 60_000;
const VOICE = 'john';

export interface PracticeHandlers {
  /** Practice for a booking: GET says whether it can start; POST starts a call and answers with the browser key and a one-time code. */
  practice(request: Request, orgId: string, bookingId: string): Promise<Response>;
  /** ThunderPhone's signed requests: which owner to play, and the finished call. */
  practiceWebhook(request: Request): Promise<Response>;
  /** Runs a failed review again, for the rep who made the call or an owner. */
  rerunPracticeReview(request: Request, orgId: string, practiceId: string): Promise<Response>;
}

export interface PracticeHandlerDeps {
  control: ControlDb;
  access: (request: Request, orgId: string) => Promise<{ userId: string; method: string; role: string } | { error: Response }>;
  practice?: PracticeConfig | null;
  usage?: UsageMeter;
  /** Finds the lines a review is built from. */
  reader: PracticeReader;
  now?: () => Date;
  random?: () => number;
}

const callId = z.union([z.number().int(), z.string().min(1)]).transform(String);
const incoming = z.object({ call_id: callId, website_context: z.string() });
const complete = z.object({
  call_id: callId,
  duration_seconds: z.number().nonnegative().nullish(),
  end_reason: z.string().nullish(),
  transcripts: z.array(z.object({ role: z.string(), content: z.unknown(), start_ms: z.number().nullish() })).nullish(),
});

const json = (body: unknown, status = 200) => Response.json(body, { status });
const hash = (code: string) => createHash('sha256').update(code).digest('hex');

/** The spoken lines, in the shape a live call's transcript has. Tool calls and system events are left out. */
function linesOf(transcripts: z.infer<typeof complete>['transcripts'], owner: PracticeOwner): Line[] {
  return (transcripts ?? []).flatMap((t) => {
    if ((t.role !== 'user' && t.role !== 'model') || typeof t.content !== 'string' || !t.content.trim()) return [];
    const rep = t.role === 'user';
    return [{ speaker: rep ? 'You' : owner.name, text: t.content.trim(), at: (t.start_ms ?? 0) / 1000, rep }];
  });
}

export function createPracticeHandlers({ control, access, practice, usage, reader, now = () => new Date(), random }: PracticeHandlerDeps): PracticeHandlers {
  const unavailable = () => json({ error: 'unavailable', message: 'Practice calls are not set up on this server' }, 503);

  /** Uses up the code and answers with the owner to play. A code works once, for two minutes. */
  async function answer(data: z.infer<typeof incoming>): Promise<Response> {
    const at = now().toISOString();
    const { rows } = await control.client.execute({
      sql: 'UPDATE practice_links SET call_id = ? WHERE code_hash = ? AND call_id IS NULL AND expires_at > ? RETURNING org_id, practice_id',
      args: [data.call_id, hash(data.website_context.trim()), at],
    });
    if (!rows[0]) return json({ error: 'forbidden' }, 403);
    const db = await control.openOrgDb(String(rows[0].org_id));
    const call = await db.execute({
      sql: "UPDATE practice_calls SET status = 'live', started_at = ? WHERE id = ? RETURNING owner",
      args: [at, String(rows[0].practice_id)],
    });
    const owner = JSON.parse(String(call.rows[0]!.owner)) as PracticeOwner;
    return json({ prompt: practicePrompt(owner), voice: VOICE, product: 'bolt', opening_line: practiceOpening(owner), agent_name: 'Practice Call' });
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

  /** Keeps the transcript and counts the minutes, once per call however often ThunderPhone sends it, then starts the review. */
  async function finish(data: z.infer<typeof complete>): Promise<void> {
    const { rows } = await control.client.execute({ sql: 'SELECT org_id, practice_id FROM practice_links WHERE call_id = ?', args: [data.call_id] });
    if (!rows[0]) return;
    const orgId = String(rows[0].org_id);
    const id = String(rows[0].practice_id);
    const db = await control.openOrgDb(orgId);
    const call = await db.execute({ sql: 'SELECT owner FROM practice_calls WHERE id = ?', args: [id] });
    const owner = JSON.parse(String(call.rows[0]!.owner)) as PracticeOwner;
    const lines = linesOf(data.transcripts, owner);
    const seconds = Math.round(data.duration_seconds ?? lines.at(-1)?.at ?? 0);
    const reviewStatus = seconds < MIN_REVIEW_SECONDS || !lines.some((l) => l.rep) ? 'short' : 'writing';
    const at = now().toISOString();
    const saved = await db.execute({
      sql: "UPDATE practice_calls SET status = 'done', transcript = ?, seconds = ?, end_reason = ?, ended_at = ?, review_status = ?, reviewed_at = ? WHERE id = ? AND status != 'done'",
      args: [JSON.stringify(lines), seconds, data.end_reason ?? null, at, reviewStatus, at, id],
    });
    if (saved.rowsAffected !== 1) return;
    await usage?.add(orgId, 'practice_minutes', seconds / 60);
    if (reviewStatus === 'writing') startReview(orgId, id);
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
      if (a.method === 'GET') return json({ ready: rows[0].content != null });
      if (rows[0].content == null) return json({ error: 'not_ready', message: 'Practice opens once this report is ready' }, 409);
      const cap = await usage?.check(orgId, 'practice_minutes');
      if (cap) return json({ error: 'cap_reached', message: cap.message }, 429);

      const report = JSON.parse(String(rows[0].content)) as Report;
      const usual = matchPlaybook(report.industry, await orgLibrary(db).playbooks())?.numbers ?? null;
      const owner = practiceOwner(report, usual, random);
      const id = randomUUID();
      const code = randomBytes(32).toString('base64url');
      const at = now();
      const expiresAt = new Date(at.getTime() + PRACTICE_CODE_MS).toISOString();
      await db.execute({
        sql: "INSERT INTO practice_calls (id, booking_id, user_id, status, owner, created_at) VALUES (?, ?, ?, 'waiting', ?, ?)",
        args: [id, bookingId, a.userId, JSON.stringify(owner), at.toISOString()],
      });
      await control.client.batch(
        [
          { sql: 'DELETE FROM practice_links WHERE call_id IS NULL AND expires_at <= ?', args: [at.toISOString()] },
          { sql: 'INSERT INTO practice_links (code_hash, org_id, practice_id, expires_at) VALUES (?, ?, ?, ?)', args: [hash(code), orgId, id, expiresAt] },
        ],
        'write',
      );
      return json({ id, code, publishableKey: practice.publishableKey, expiresAt }, 201);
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

    async practiceWebhook(request) {
      if (!practice) return unavailable();
      const body = await request.text();
      if (Buffer.byteLength(body) > MAX_PRACTICE_WEBHOOK_BYTES) return json({ error: 'too_large' }, 413);
      const { pathname, search } = new URL(request.url);
      const signed = verifySignature({
        header: request.headers.get(SIGNATURE_HEADER),
        secret: practice.webhookSecrets,
        method: request.method,
        path: pathname + search,
        body,
      });
      if (!signed) return json({ error: 'unauthorized' }, 401);
      let event: { type?: unknown; event_id?: unknown; data?: unknown };
      try {
        event = JSON.parse(body);
      } catch {
        return json({ error: 'invalid' }, 400);
      }
      if (event.type === 'web.complete') {
        const parsed = complete.safeParse(event.data);
        if (!parsed.success) return json({ error: 'invalid' }, 400);
        await finish(parsed.data);
        return json({ ok: true });
      }
      // With an event_id it is only a notification that a session started, not the question of who to play.
      if (event.type === 'web.incoming' && !event.event_id) {
        const parsed = incoming.safeParse(event.data);
        return parsed.success ? answer(parsed.data) : json({ error: 'forbidden' }, 403);
      }
      return json({ ok: true });
    },
  };
}
