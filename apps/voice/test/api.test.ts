import { createHash } from 'node:crypto';

import type { PracticeTranscript } from '@prepwon/domain';
import { TokenVerifier } from 'livekit-server-sdk';
import { describe, expect, it, vi } from 'vitest';

import { apiConfigFromEnv, practiceApi } from '../src/api.ts';

const KEYS = { apiKey: 'key', apiSecret: 'a-secret-long-enough-to-sign-tokens-with' };
const call: PracticeTranscript = { room: 'r1', seconds: 61, endReason: null, lines: [{ rep: true, text: 'Hi', at: 1 }] };

function setup(...answers: (Response | Error)[]) {
  const fetcher = vi.fn<typeof fetch>(async () => {
    const next = answers.shift()!;
    if (next instanceof Error) throw next;
    return next;
  });
  return { fetcher, api: practiceApi({ baseUrl: 'https://api.test', ...KEYS, fetcher, retryMs: [0, 0] }) };
}

describe('the requests to the API server', () => {
  it('signs a hash of the body with the LiveKit secret', async () => {
    const brief = { prompt: 'You are Ada', opening: 'Hi there.', voice: null };
    const { api, fetcher } = setup(Response.json(brief));
    expect(await api.begin('r1')).toEqual(brief);
    const [url, init] = fetcher.mock.calls[0]!;
    expect(String(url)).toBe('https://api.test/practice/voice/begin');
    expect(init!.body).toBe('{"room":"r1"}');
    const token = new Headers(init!.headers).get('authorization')!.slice('Bearer '.length);
    const claims = await new TokenVerifier(KEYS.apiKey, KEYS.apiSecret).verify(token);
    expect(claims.sha256).toBe(createHash('sha256').update('{"room":"r1"}').digest('base64'));
  });

  it('plays nobody when the server refuses the room', async () => {
    const { api, fetcher } = setup(new Response(null, { status: 403 }));
    await expect(api.begin('r1')).rejects.toThrow('403');
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('sends a finished call again while the server is away, then gives up', async () => {
    const back = setup(new Error('offline'), new Response(null, { status: 502 }), new Response('{}'));
    await back.api.finish(call);
    expect(back.fetcher).toHaveBeenCalledTimes(3);
    const gone = setup(new Error('offline'), new Error('offline'), new Error('offline'));
    await expect(gone.api.finish(call)).rejects.toThrow('offline');
  });

  it('does not repeat a finished call the server refused', async () => {
    const { api, fetcher } = setup(new Response(null, { status: 401 }));
    await expect(api.finish(call)).rejects.toThrow('401');
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('names a missing setting', () => {
    expect(() => apiConfigFromEnv({ LIVEKIT_API_KEY: 'k', LIVEKIT_API_SECRET: 's' })).toThrow('PREPWON_API_URL');
    expect(apiConfigFromEnv({ PREPWON_API_URL: 'https://a', LIVEKIT_API_KEY: 'k', LIVEKIT_API_SECRET: 's' })).toEqual({ baseUrl: 'https://a', apiKey: 'k', apiSecret: 's' });
  });
});
