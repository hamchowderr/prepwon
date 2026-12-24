import { EventEmitter } from 'node:events';

import { initializeLogger, type JobContext, llm, voice } from '@livekit/agents';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { PracticeVoice } from '@prepwon/domain';

import type { PracticeApi } from '../src/api.ts';
import { ownerVoice, VOICE_IDS } from '../src/voice.ts';
import { MAX_CALLS, practiceCall, spokenLines, TIME_UP, workerLoad } from '../src/call.ts';

initializeLogger({ pretty: false, level: 'silent' });

const START = 1_000_000;

/** What was said, with the parts of a session that are not speech. */
function history() {
  const chat = new llm.ChatContext();
  chat.addMessage({ role: 'system', content: 'You are Ada', createdAt: START });
  chat.addMessage({ role: 'assistant', content: 'Hello, Ada speaking.', createdAt: START + 500 });
  chat.addMessage({ role: 'user', content: 'Hi Ada.', createdAt: START + 4000 });
  chat.addMessage({ role: 'assistant', content: ' ', createdAt: START + 5000 });
  return chat;
}

class FakeSession extends EventEmitter {
  agentState = 'listening';
  history = history();
  say = vi.fn(() => ({ waitForPlayout: async () => {} }));
}

function setup(api: Partial<PracticeApi> = {}) {
  const session = new FakeSession();
  const ctx = { job: { room: { name: 'r1' }, enableRecording: true }, deleteRoom: vi.fn(async () => {}), shutdown: vi.fn() };
  const server = { begin: vi.fn(async () => ({ prompt: 'You are Ada', opening: 'Hello, Ada speaking.', voice: 'male' as const })), finish: vi.fn(async () => {}), ...api };
  const speak = vi.fn((voice: PracticeVoice | null | undefined) => ownerVoice(voice, { apiKey: 'k', apiSecret: 's' }));
  const call = practiceCall(server, { maxSeconds: 60, speak });
  const args = { ctx: ctx as unknown as JobContext, metadata: {}, roomName: 'r1' };
  return {
    session,
    ctx,
    server,
    speak,
    call,
    args,
    start: async () => {
      const agent = await call.agent(args);
      call.onSessionStart({ ...args, session: session as unknown as voice.AgentSession, agent: undefined as never });
      return agent;
    },
    end: () => call.onCallEnd({ ...args, memory: false, memoryInstance: null }),
  };
}

beforeEach(() => void vi.useFakeTimers({ now: START }));
afterEach(() => void vi.useRealTimers());

describe('a practice call in the voice worker', () => {
  it('keeps no copy of the call in LiveKit Cloud, even when the project records', async () => {
    const { ctx, start } = setup();
    await start();
    expect(ctx.job.enableRecording).toBe(false);
  });

  it('plays the owner the server names, who answers first', async () => {
    const t = setup();
    const agent = await t.start();
    expect(t.server.begin).toHaveBeenCalledWith('r1');
    expect(await agent.getInstructions()).toMatch(/^You are Ada\n\n/);
    expect(t.call.configuration.greeting.text(t.args)).toBe('Hello, Ada speaking.');
  });

  it("speaks in the owner's voice, with the guide to its tones", async () => {
    const t = setup();
    const agent = await t.start();
    const speech = t.call.configuration.tts(t.args)!;
    expect(speech.sampleRate).toBe(24_000);
    expect(t.speak).toHaveBeenCalledWith('male');
    expect(new Set(Object.values(VOICE_IDS)).size).toBe(2);
    // Without this the tones are never used, and the owner sounds flat.
    const instructions = await agent.getInstructions();
    expect(instructions).toContain('<expr type="expression"');
    expect(instructions).toContain('sighing');
    expect(instructions).not.toMatch(/sobbing|yawning/);
  });

  it('keeps the tones out of the transcript', () => {
    const chat = new llm.ChatContext();
    chat.addMessage({ role: 'assistant', content: '<expr type="expression" label="curious"/> Hi, <expr type="prosody" label="emphasis">really</expr>?', createdAt: START });
    expect(spokenLines({ history: chat }, START)).toEqual([{ rep: false, text: 'Hi, really?', at: 0 }]);
  });

  it('closes the room when there is no owner to play', async () => {
    const t = setup({ begin: vi.fn(async () => Promise.reject(new Error('403'))) });
    await expect(t.call.agent(t.args)).rejects.toThrow('403');
    expect(t.ctx.deleteRoom).toHaveBeenCalledWith('r1');
    await t.end();
    expect(t.server.finish).not.toHaveBeenCalled();
  });

  it('sends what was said once the rep hangs up', async () => {
    const t = setup();
    await t.start();
    vi.setSystemTime(START + 42_000);
    t.session.emit(voice.AgentSessionEventTypes.Close, { reason: 'participant_disconnected' });
    await vi.advanceTimersByTimeAsync(0);
    expect(t.ctx.shutdown).toHaveBeenCalled();
    await t.end();
    expect(t.server.finish).toHaveBeenCalledExactlyOnceWith({
      room: 'r1',
      seconds: 42,
      endReason: 'participant_disconnected',
      lines: [
        { rep: false, text: 'Hello, Ada speaking.', at: 0.5 },
        { rep: true, text: 'Hi Ada.', at: 4 },
      ],
    });
    // The timer went with the call.
    await vi.advanceTimersByTimeAsync(120_000);
    expect(t.session.say).not.toHaveBeenCalled();
  });

  it('says goodbye and ends the call at the time limit', async () => {
    const t = setup();
    await t.start();
    await vi.advanceTimersByTimeAsync(59_000);
    expect(t.session.say).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(t.session.say).toHaveBeenCalledWith(TIME_UP, expect.anything());
    expect(t.ctx.deleteRoom).toHaveBeenCalled();
    expect(t.ctx.shutdown).toHaveBeenCalled();
    await t.end();
    expect(t.server.finish).toHaveBeenCalledWith(expect.objectContaining({ endReason: 'time_limit' }));
  });

  it('never puts a line before the start', () => {
    expect(spokenLines({ history: history() }, START + 1000)[0]!.at).toBe(0);
  });
});

it('counts itself full by its own calls, not by how busy the machine is', async () => {
  expect(await workerLoad({ activeJobs: [] })).toBe(0);
  expect(await workerLoad({ activeJobs: Array(MAX_CALLS - 1) })).toBeLessThan(1);
  expect(await workerLoad({ activeJobs: Array(MAX_CALLS) })).toBe(1);
});
