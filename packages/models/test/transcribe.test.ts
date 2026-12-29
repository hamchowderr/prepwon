import { createGateway } from '@ai-sdk/gateway'
import { describe, expect, it } from 'vitest'

import { transcribeAudio } from '../src/index.ts'

/** The gateway with its answer given, in the shape it documents for Scribe. */
function answering(body: unknown, status = 200) {
  const sent: { url: string; headers: Headers; body: { audio: string; providerOptions: unknown } }[] = []
  const provider = createGateway({
    apiKey: 'stub',
    fetch: async (input, init) => {
      sent.push({ url: String(input), headers: new Headers(init?.headers), body: JSON.parse(String(init?.body)) })
      return Response.json(body, { status })
    },
  })
  return { provider, sent }
}

const word = (text: string, start: number, speaker_id: string, type = 'word') => ({ text, type, start, end: start + 0.4, speaker_id })

describe('an audio file', () => {
  it('becomes one turn for each time someone speaks', async () => {
    const words = [
      word('Who', 1, 'speaker_0'), word(' ', 1.4, 'speaker_0', 'spacing'), word('answers?', 1.5, 'speaker_0'),
      word('[laughs]', 2, 'speaker_1', 'audio_event'),
      word('Nobody.', 3, 'speaker_1'), word(' ', 3.4, 'speaker_1', 'spacing'), word('Why?', 3.5, 'speaker_1'),
      word('Tell me.', 5, 'speaker_0'),
    ]
    const { provider, sent } = answering({ text: 'x', durationInSeconds: 90, providerMetadata: { elevenlabs: { words } } })
    expect(await transcribeAudio(new Uint8Array([1, 2, 3]), { provider })).toEqual({
      turns: [
        { speaker: 'Speaker 1', text: 'Who answers?', at: 1 },
        { speaker: 'Speaker 2', text: 'Nobody. Why?', at: 3 },
        { speaker: 'Speaker 1', text: 'Tell me.', at: 5 },
      ],
      seconds: 90,
    })
    expect(sent[0]!.headers.get('ai-model-id')).toBe('elevenlabs/scribe-v2')
    expect(sent[0]!.body.audio).toBe('AQID')
  })

  it('throws when the file is not audio', async () => {
    const { provider } = answering({ error: { message: 'bad audio', type: 'invalid_request_error' } }, 400)
    await expect(transcribeAudio(new Uint8Array([1]), { provider })).rejects.toThrow()
  })
})
