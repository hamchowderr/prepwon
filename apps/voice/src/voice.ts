import { inference, type tts, type voice } from '@livekit/agents';
import type { PracticeVoice } from '@prepwon/domain';

/** The speech model. It is paid through the LiveKit project, and it can sigh, chuckle and change its tone. */
export const SPEECH_MODEL = 'fishaudio/s3-pro';

/** American voices made for conversation: Hannah and Adrian in LiveKit's list. */
export const VOICE_IDS: Record<PracticeVoice, string> = {
  female: '9a9cf47702da476aa4629e2506d4a857',
  male: 'bf322df2096a46f18c579d0baa36f41d',
};

/** The rate LiveKit rooms play. The library's own default is 16000, which sounds like a phone line. */
const SAMPLE_RATE = 24_000;

/** Lets the model put a tone on what the owner says. The tags for it never reach the transcript. */
export const EXPRESSIVE: voice.ExpressiveOptions = {
  speechSteering: { nonverbalSounds: { crying: false, vocalizing: false, reflexSounds: false } },
};

/** The voice for one call. A booked prospect has none set, and gets the first. */
export const ownerVoice = (voice: PracticeVoice | null | undefined, keys: { apiKey?: string; apiSecret?: string } = {}) =>
  new inference.TTS({ model: SPEECH_MODEL, voice: VOICE_IDS[voice ?? 'female'], language: 'en', sampleRate: SAMPLE_RATE, ...keys });

/**
 * The owner's instructions with the guide to the voice's tags. LiveKit adds
 * that guide as a system message, and Mastra's bridge leaves those out.
 */
export function withDelivery(prompt: string, speech: tts.TTS): string {
  const guide = speech.markup.llmInstructions({ speechSteering: EXPRESSIVE.speechSteering });
  return [prompt, guide].filter(Boolean).join('\n\n');
}
