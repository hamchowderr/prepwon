/**
 * The voice of practice calls: a LiveKit agent worker, a process of its own.
 * It waits for a practice room, plays the owner in it and sends the finished
 * call to the API server.
 *
 * Env: LIVEKIT_URL, LIVEKIT_API_KEY, LIVEKIT_API_SECRET (the API server's
 * values), PREPWON_API_URL, AI_GATEWAY_API_KEY.
 */
import { fileURLToPath } from 'node:url';

import { inference } from '@livekit/agents';
import { Mastra } from '@mastra/core/mastra';
import { createLiveKitWorker, runLiveKitWorker } from '@mastra/livekit/worker';
import { PRACTICE_VOICE_AGENT } from '@prepwon/domain';

import { apiConfigFromEnv, practiceApi, type PracticeApi } from './api.ts';
import { practiceCall, workerLoad } from './call.ts';

// Read on the first call, so the image can be built without them.
let configured: PracticeApi | undefined;
const connect = () => (configured ??= practiceApi(apiConfigFromEnv(process.env)));
const api: PracticeApi = { begin: (room) => connect().begin(room), finish: (call) => connect().finish(call) };

const call = practiceCall(api);

export default createLiveKitWorker({
  mastra: new Mastra({}),
  // A LiveKit Inference model, paid through the LiveKit project, like the voice in voice.ts.
  stt: 'deepgram/nova-3',
  memory: false,
  observability: false,
  ...call,
  configuration: {
    ...call.configuration,
    // Made per call, because it runs in the job's own inference process. The local model has no per-request cost.
    turnDetection: () => new inference.TurnDetector({ version: 'v1-mini' }),
  },
});

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  runLiveKitWorker({ entry: import.meta.url, agentName: PRACTICE_VOICE_AGENT, serverOptions: { numIdleProcesses: 1, loadFunc: workerLoad, loadThreshold: 1 } });
}
