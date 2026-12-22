import { createHash } from 'node:crypto';

import { PRACTICE_VOICE_PATHS, type PracticeBrief, type PracticeTranscript } from '@prepwon/domain';
import { AccessToken } from 'livekit-server-sdk';

export interface PracticeApi {
  /** Who to play in this room. A room is answered once, so a second worker in it gets an error. */
  begin(room: string): Promise<PracticeBrief>;
  /** Sends the finished call, trying again when the server is briefly away. */
  finish(call: PracticeTranscript): Promise<void>;
}

export interface PracticeApiConfig {
  /** The API server, e.g. https://api.example.com. */
  baseUrl: string;
  apiKey: string;
  apiSecret: string;
  fetcher?: typeof fetch;
  /** Waits before each retry of `finish`. */
  retryMs?: number[];
}

/** PREPWON_API_URL, LIVEKIT_API_KEY and LIVEKIT_API_SECRET. */
export function apiConfigFromEnv(env: NodeJS.ProcessEnv): PracticeApiConfig {
  const read = (name: string) => {
    const value = env[name]?.trim();
    if (!value) throw new Error(`${name} is not set`);
    return value;
  };
  return { baseUrl: read('PREPWON_API_URL'), apiKey: read('LIVEKIT_API_KEY'), apiSecret: read('LIVEKIT_API_SECRET') };
}

/** Requests to the API server, signed with the LiveKit secret over a hash of the body. */
export function practiceApi({ baseUrl, apiKey, apiSecret, fetcher = fetch, retryMs = [500, 2000] }: PracticeApiConfig): PracticeApi {
  async function post(path: string, data: unknown): Promise<Response> {
    const body = JSON.stringify(data);
    const token = new AccessToken(apiKey, apiSecret, { ttl: 60 });
    token.sha256 = createHash('sha256').update(body).digest('base64');
    return fetcher(new URL(path, baseUrl), {
      method: 'POST',
      headers: { authorization: `Bearer ${await token.toJwt()}`, 'content-type': 'application/json' },
      body,
      signal: AbortSignal.timeout(5000),
    });
  }

  return {
    async begin(room) {
      const res = await post(PRACTICE_VOICE_PATHS.begin, { room });
      if (!res.ok) throw new Error(`The API server gave no owner to play (${res.status})`);
      return (await res.json()) as PracticeBrief;
    },

    async finish(call) {
      for (let attempt = 0; ; attempt++) {
        const res = await post(PRACTICE_VOICE_PATHS.finish, call).catch((error: unknown) => error as Error);
        if (res instanceof Response && res.ok) return;
        const wait = retryMs[attempt];
        // A refusal will not change on another try.
        if (wait === undefined || (res instanceof Response && res.status < 500)) {
          throw new Error(`The finished call was not saved (${res instanceof Response ? res.status : res.message})`);
        }
        await new Promise((resolve) => setTimeout(resolve, wait));
      }
    },
  };
}
