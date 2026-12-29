import { createHmac, timingSafeEqual } from 'node:crypto';

import { besideView, type CallState, prospectView, questionsByHand, repView, SOUND_SOURCES } from '@prepwon/domain';
import { speechFrom, utteranceFrom } from '@prepwon/meetings';
import { z } from 'zod';

import type { LiveCallRef, LiveCalls, LiveContext } from './service.ts';

export type LiveAction = 'view' | 'stream' | 'math' | 'better';

export interface LiveHandlers {
  /** Recall's realtime webhook for one call's bot or computer recording: transcript lines and speech events. */
  transcript(request: Request, orgId: string, callId: string): Promise<Response>;
  /** The rep's live view, its stream, and the switches that show the numbers and the before and after on the prospect's screen. */
  call(request: Request, orgId: string, callId: string, action: LiveAction): Promise<Response>;
  /** The prospect's screen (the bot's camera page reads it): what they said, never estimates, offers or coaching. */
  screen(request: Request, orgId: string, callId: string, stream: boolean): Promise<Response>;
}

type Access = (request: Request, orgId: string) => Promise<{ userId: string; method: string; role: string } | { error: Response }>;

export interface LiveHandlerDeps {
  live?: LiveCalls;
  /** The signed-in member's role in the org, or the answer to send instead. */
  access: Access;
  /** Signs the prospect screen's link. */
  screenSecret: string;
  /** The web app's address: the prospect screen's page lives there. */
  appUrl: string;
}

export const MAX_REALTIME_BYTES = 64 * 1024;
export const showInput = z.strictObject({ show: z.boolean() });

const json = (body: unknown, status = 200) => Response.json(body, { status });

/** The prospect screen's link token for one call: an HMAC, so nothing is stored and no other call's token works. */
export function screenToken(secret: string, orgId: string, callId: string): string {
  return createHmac('sha256', secret).update(`screen:${orgId}:${callId}`).digest('base64url');
}

function sameToken(given: string, expected: string): boolean {
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(new Uint8Array(a), new Uint8Array(b));
}

/** Server-sent events: the view now, then the view after each change, until the client goes. */
function sse(request: Request, live: LiveCalls, orgId: string, callId: string, first: CallState, view: (s: CallState) => unknown): Response {
  const enc = new TextEncoder();
  let stop = () => {};
  const body = new ReadableStream<Uint8Array>({
    start(ctrl) {
      const send = (s: CallState) => {
        try {
          ctrl.enqueue(enc.encode(`data: ${JSON.stringify(view(s))}\n\n`));
        } catch {
          stop();
        }
      };
      const unsubscribe = live.subscribe(orgId, callId, send);
      const keepAlive = setInterval(() => {
        try {
          ctrl.enqueue(enc.encode(': ping\n\n'));
        } catch {
          stop();
        }
      }, 25_000);
      stop = () => {
        unsubscribe();
        clearInterval(keepAlive);
      };
      request.signal.addEventListener('abort', () => {
        stop();
        try {
          ctrl.close();
        } catch {}
      });
      send(first);
    },
    cancel() {
      stop();
    },
  });
  return new Response(body, {
    headers: { 'content-type': 'text/event-stream', 'cache-control': 'no-cache, no-transform', connection: 'keep-alive', 'x-accel-buffering': 'no' },
  });
}

export function createLiveHandlers({ live, access, screenSecret, appUrl }: LiveHandlerDeps): LiveHandlers {
  const unavailable = () => json({ error: 'unavailable', message: 'Live calls are not set up on this server' }, 503);
  const notFound = () => json({ error: 'not_found' }, 404);

  return {
    async transcript(request, orgId, callId) {
      if (!live) return unavailable();
      const ref = await live.find(orgId, callId).catch(() => null);
      const { searchParams } = new URL(request.url);
      const [token, source] = [searchParams.get('token') ?? '', searchParams.get('source')];
      // Same answer for a missing call and a wrong token, so neither can be probed.
      if (!ref || !live.checkHook(ref, token)) return json({ error: 'unauthorized' }, 401);
      const text = await request.text();
      if (Buffer.byteLength(text) > MAX_REALTIME_BYTES) return json({ error: 'too_large' }, 413);
      let body: unknown;
      try {
        body = JSON.parse(text);
      } catch {
        return json({ error: 'invalid' }, 400);
      }
      const line = utteranceFrom(body);
      if (line) await live.line(orgId, callId, ref, line.utterance, SOUND_SOURCES.find((s) => s === source));
      const speech = speechFrom(body);
      if (speech) await live.speech(orgId, callId, ref, speech);
      return json({ ok: true });
    },

    async call(request, orgId, callId, action) {
      const a = await access(request, orgId);
      if ('error' in a) return a.error;
      if (!live) return unavailable();
      const ref = await live.find(orgId, callId);
      // A rep sees booking calls and their own calendar's calls; an owner sees every call.
      if (!ref || (a.role !== 'owner' && ref.source === 'calendar' && ref.userId !== a.userId)) return notFound();

      if (action === 'math' || action === 'better') {
        if (a.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
        let parsed: z.ZodSafeParseResult<z.infer<typeof showInput>>;
        try {
          parsed = showInput.safeParse(await request.json());
        } catch {
          return json({ error: 'invalid', message: 'The body is not JSON' }, 400);
        }
        if (!parsed.success) return json({ error: 'invalid', message: 'show: true or false' }, 400);
        const s = await live[action === 'math' ? 'showMath' : 'showBetter'](orgId, callId, ref, parsed.data.show);
        return json(prospectView(s));
      }
      if (a.method !== 'GET') return json({ error: 'method_not_allowed' }, 405);
      const ctx: LiveContext = await live.context(orgId, callId, ref);
      const screenUrl = `${appUrl}/screen/${orgId}/${callId}?token=${screenToken(screenSecret, orgId, callId)}`;
      const view = (s: CallState) => {
        const rep = repView(s, ctx.offers, ctx.estimates, ctx.years, ctx.left(), ctx.answers, ctx.booked);
        return { ...rep, beside: besideView(rep, questionsByHand(s, ctx.report)), source: ref.source, screenUrl };
      };
      const state = await live.state(orgId, callId, ref);
      return action === 'stream' ? sse(request, live, orgId, callId, state, view) : json(view(state));
    },

    async screen(request, orgId, callId, stream) {
      if (!live) return unavailable();
      const token = new URL(request.url).searchParams.get('token') ?? '';
      if (!sameToken(token, screenToken(screenSecret, orgId, callId))) return json({ error: 'unauthorized' }, 401);
      const ref: LiveCallRef | null = await live.find(orgId, callId).catch(() => null);
      if (!ref) return notFound();
      const state = await live.state(orgId, callId, ref);
      return stream ? sse(request, live, orgId, callId, state, prospectView) : json(prospectView(state));
    },
  };
}
