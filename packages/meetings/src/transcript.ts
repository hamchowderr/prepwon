/** One finalized utterance from a Recall `transcript.data` event. */
export type Utterance = {
  speakerId: number
  speaker: string
  isHost: boolean
  text: string
  /** Seconds from the start of the recording. */
  at: number
  /** The speaker's email, when Recall matched them to a calendar invitee. */
  email: string | null
}

/** One speaker turn in a downloaded transcript (JSON transcript download schema). */
export type TranscriptPart = {
  participant?: { id?: number; name?: string | null; is_host?: boolean | null }
  words?: { text?: string; start_timestamp?: { relative?: number | null } | null }[]
}

type TranscriptEvent = {
  event?: string
  data?: {
    data?: {
      words?: { text?: string; start_timestamp?: { relative?: number } | null }[]
      participant?: { id?: number; name?: string | null; is_host?: boolean | null; email?: string | null }
    }
    bot?: { id?: string }
  }
}

function joinWords(words: { text?: string }[]): string {
  return words
    .map((w) => w.text ?? '')
    .join(' ')
    .replace(/\s+([,.!?;:])/g, '$1')
    .replace(/\s+/g, ' ')
    .trim()
}

/** The utterance in a `transcript.data` event body, or null for other events and empty lines. */
export function utteranceFrom(body: unknown): { botId?: string; utterance: Utterance } | null {
  const ev = body as TranscriptEvent
  if (ev?.event !== 'transcript.data') return null
  const d = ev.data?.data
  const words = d?.words ?? []
  const text = joinWords(words)
  if (!text) return null
  const p = d?.participant ?? {}
  return {
    botId: ev.data?.bot?.id,
    utterance: {
      speakerId: p.id ?? -1,
      speaker: p.name?.trim() || `Speaker ${p.id ?? '?'}`,
      isHost: !!p.is_host,
      email: p.email?.trim().toLowerCase() || null,
      text,
      at: words[0]?.start_timestamp?.relative ?? 0,
    },
  }
}

/** Each turn of a downloaded transcript, with who spoke and when. */
export function spokenLines(parts: TranscriptPart[]): Pick<Utterance, 'speaker' | 'isHost' | 'text' | 'at'>[] {
  return parts.flatMap((p) => {
    const text = joinWords(p.words ?? [])
    const { id, name, is_host } = p.participant ?? {}
    return text ? [{ speaker: name?.trim() || `Speaker ${id ?? '?'}`, isHost: !!is_host, text, at: p.words?.[0]?.start_timestamp?.relative ?? 0 }] : []
  })
}

/** "Name: words" lines from a downloaded transcript. */
export const readableTranscript = (parts: TranscriptPart[]): string =>
  spokenLines(parts)
    .map((l) => `${l.speaker}: ${l.text}`)
    .join('\n')

/** A participant starting or stopping speaking, from `participant_events.speech_on` / `speech_off`. */
export type SpeechEvent = { participantId: number; name: string; on: boolean; at: number }

type ParticipantEvent = {
  event?: string
  data?: {
    data?: { participant?: { id?: number; name?: string | null }; timestamp?: { relative?: number | null } | null }
    bot?: { id?: string }
  }
}

/** The speech event in a realtime webhook body, or null for other events. `at` is seconds from the start of the recording. */
export function speechFrom(body: unknown): SpeechEvent | null {
  const ev = body as ParticipantEvent
  const on = ev?.event === 'participant_events.speech_on'
  if (!on && ev?.event !== 'participant_events.speech_off') return null
  const d = ev.data?.data
  const id = d?.participant?.id
  const at = d?.timestamp?.relative
  if (typeof id !== 'number' || typeof at !== 'number') return null
  return { participantId: id, name: d?.participant?.name?.trim() || `Speaker ${id}`, on, at }
}
