import type { inference, JobContext, voice } from '@livekit/agents';
import { voice as lk } from '@livekit/agents';
import { Agent } from '@mastra/core/agent';
import { MAX_PRACTICE_SECONDS, type PracticeTranscript } from '@prepwon/domain';
import { resolveModel } from '@prepwon/models';
import { type CreateLiveKitWorkerOptions, runEndCall } from '@mastra/livekit/worker';

import type { PracticeApi } from './api.ts';
import { EXPRESSIVE, ownerVoice, withDelivery } from './voice.ts';

/** What the owner says when the time is up. */
export const TIME_UP = 'I have to run to my next job. Thanks for the call.';

/** Calls one worker takes at once. Each is a process of its own. */
export const MAX_CALLS = 5;

/**
 * How full the worker is, from 0 to 1. LiveKit's default measures the machine's
 * CPU, so on a shared server other apps' work would turn practice calls away.
 */
export const workerLoad = async (worker: { activeJobs: readonly unknown[] }) => worker.activeJobs.length / MAX_CALLS;

type History = Pick<voice.AgentSession, 'history'>;

/** The spoken lines of a session. Tool calls and instructions are left out, and what an interruption cut off was never said. */
export function spokenLines(session: History, startedAt: number): PracticeTranscript['lines'] {
  return session.history.items.flatMap((item) => {
    if (item.type !== 'message' || (item.role !== 'user' && item.role !== 'assistant')) return [];
    const text = item.textContent?.trim();
    return text ? [{ rep: item.role === 'user', text, at: Math.max(0, (item.createdAt - startedAt) / 1000) }] : [];
  });
}

interface Call {
  opening: string;
  speech: inference.TTS<string>;
  startedAt: number;
  session?: voice.AgentSession;
  endReason: string | null;
}

/** The parts of the voice worker that make a session a practice call: who to play, the time limit and the finished transcript. */
export function practiceCall(api: PracticeApi, { maxSeconds = MAX_PRACTICE_SECONDS, now = Date.now, speak = ownerVoice } = {}) {
  const calls = new WeakMap<JobContext, Call>();
  const log = { warn: (message: string, ...args: unknown[]) => console.warn(`[PRACTICE] ${message}`, ...args) };
  const roomOf = (ctx: JobContext) => ctx.job.room?.name ?? '';
  const closeRoom = (ctx: JobContext) => ctx.deleteRoom(roomOf(ctx)).catch((error: unknown) => log.warn('room not closed', error));

  return {
    async agent({ ctx }) {
      // Off whatever the LiveKit project's setting is: it would keep a copy of the call's audio and words in LiveKit Cloud.
      ctx.job.enableRecording = false;
      try {
        const { prompt, opening, voice } = await api.begin(roomOf(ctx));
        const speech = speak(voice);
        calls.set(ctx, { opening, speech, startedAt: now(), endReason: null });
        return new Agent({ id: 'practice-owner', name: 'Practice owner', instructions: withDelivery(prompt, speech), model: () => resolveModel('practice') });
      } catch (error) {
        // Nobody will speak in this room, so the rep is not left waiting in it.
        await closeRoom(ctx);
        throw error;
      }
    },

    configuration: { greeting: { text: ({ ctx }) => calls.get(ctx)?.opening }, tts: ({ ctx }) => calls.get(ctx)?.speech },
    sessionOptions: { expressive: EXPRESSIVE },
    // The reply is written while the rep finishes the sentence, so the owner answers sooner.
    turnHandling: { preemptiveGeneration: { enabled: true } },

    onSessionStart({ session, ctx }) {
      const call = calls.get(ctx)!;
      call.session = session;
      const timer = setTimeout(() => {
        call.endReason = 'time_limit';
        void runEndCall(session, ctx, { reason: 'time_limit', message: TIME_UP }, log);
      }, maxSeconds * 1000);
      session.on(lk.AgentSessionEventTypes.Close, async ({ reason }) => {
        clearTimeout(timer);
        call.endReason ??= reason;
        await closeRoom(ctx);
        ctx.shutdown(reason);
      });
    },

    async onCallEnd({ ctx, roomName }) {
      const call = calls.get(ctx);
      if (!call?.session) return;
      const { session, startedAt, endReason } = call;
      await api.finish({ room: roomName, seconds: (now() - startedAt) / 1000, endReason, lines: spokenLines(session, startedAt) });
    },
  } satisfies Partial<CreateLiveKitWorkerOptions>;
}
