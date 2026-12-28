import { createGateway, gateway } from '@ai-sdk/gateway'
import { transcribe } from 'ai'

import { aimockBaseUrl, isAIMockEnabled } from './index.ts'

/** Tells the speakers apart and takes any usual audio or video file. */
export const TRANSCRIPTION_MODEL_ID = 'elevenlabs/scribe-v2'

/** A file's words by speaker ("Speaker 1", "Speaker 2"), and how long it plays. */
export type AudioTranscript = { turns: { speaker: string; text: string; at: number }[]; seconds: number }

/** Each word as Scribe reports it, beside the plain text the AI SDK returns. */
type Word = { text?: string; type?: string; start?: number; end?: number; speaker_id?: string }

/** Turns an audio file into words. Throws when the file is not audio. */
export async function transcribeAudio(
  audio: Uint8Array,
  { signal, provider = isAIMockEnabled() ? createGateway({ apiKey: 'mock', baseURL: `${aimockBaseUrl()}/v4/ai` }) : gateway }: { signal?: AbortSignal; provider?: Pick<typeof gateway, 'transcriptionModel'> } = {},
): Promise<AudioTranscript> {
  const result = await transcribe({
    model: provider.transcriptionModel(TRANSCRIPTION_MODEL_ID),
    audio,
    maxRetries: 1,
    abortSignal: signal,
    providerOptions: { elevenlabs: { diarize: true, tagAudioEvents: false } },
  })
  const words = (result.providerMetadata.elevenlabs?.words ?? []) as Word[]
  const names = new Map<string, string>()
  const turns: AudioTranscript['turns'] = []
  let speaking: string | undefined
  for (const w of words) {
    if (w.type === 'audio_event' || !w.text) continue
    if (w.type !== 'spacing' && w.speaker_id && w.speaker_id !== speaking) {
      speaking = w.speaker_id
      if (!names.has(speaking)) names.set(speaking, `Speaker ${names.size + 1}`)
      turns.push({ speaker: names.get(speaking)!, text: '', at: w.start ?? 0 })
    }
    const turn = turns.at(-1)
    if (turn) turn.text += w.text
  }
  return {
    turns: turns.map((t) => ({ ...t, text: t.text.replace(/\s+/g, ' ').trim() })).filter((t) => t.text),
    seconds: result.durationInSeconds ?? words.at(-1)?.end ?? 0,
  }
}
