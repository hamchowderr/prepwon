import { describe, expect, it } from 'vitest'
import { RecallClient, RecallError, createBotBody, isMeetingLink, isNotetaker, meetingPlatform, signRecallWebhook, speechFrom, spokenLines, utteranceFrom, verifyRecallWebhook } from '../src'
import createBotResponse from './fixtures/create-bot.response.json'

const SECRET = 'whsec_' + Buffer.from('test-secret-bytes-0123456789abcdef').toString('base64')
const noSleep = async () => {}

type Seen = { url: string; init: RequestInit }
function fakeFetch(responses: Response[], seen: Seen[] = []) {
  const fn = (async (url: string, init: RequestInit) => {
    seen.push({ url, init })
    return responses.shift() ?? new Response('{}', { status: 500 })
  }) as unknown as typeof fetch
  return { fn, seen }
}
const json = (body: unknown, status = 200, headers?: Record<string, string>) => new Response(JSON.stringify(body), { status, headers })

describe('createBot', () => {
  const input = { meetingUrl: 'https://meet.google.com/abc-defg-hij', botName: 'Notetaker', transcriptWebhookUrl: 'https://x/hook', joinAt: new Date('2026-12-01T15:00:00Z'), metadata: { call: 'c1' } }

  it('posts the bot body with the key and returns the recorded response', async () => {
    const { fn, seen } = fakeFetch([json(createBotResponse, 201)])
    const bot = await new RecallClient({ apiKey: 'key_123', fetch: fn }).createBot(input)
    expect(bot.id).toBe('7b1c1f5e-3c0a-4c55-9d52-0a5c8e1d2f10')
    expect(seen[0]!.url).toBe('https://us-west-2.recall.ai/api/v1/bot/')
    expect(seen[0]!.init.method).toBe('POST')
    expect((seen[0]!.init.headers as Record<string, string>).Authorization).toBe('key_123')
    expect(JSON.parse(seen[0]!.init.body as string)).toMatchObject({ meeting_url: input.meetingUrl, bot_name: 'Notetaker', join_at: '2026-12-01T15:00:00.000Z', metadata: { call: 'c1' } })
  })

  it('uses the region or base URL it is given', async () => {
    const a = fakeFetch([json({ id: 'b' })])
    await new RecallClient({ apiKey: 'k', region: 'eu-central-1', fetch: a.fn }).getRecording('b')
    expect(a.seen[0]!.url).toBe('https://eu-central-1.recall.ai/api/v1/recording/b/')
    const b = fakeFetch([json({ id: 'b' })])
    await new RecallClient({ apiKey: 'k', baseUrl: 'https://recall.test/', fetch: b.fn }).getRecording('b')
    expect(b.seen[0]!.url).toBe('https://recall.test/api/v1/recording/b/')
  })

  it('needs an api key', () => {
    expect(() => new RecallClient({ apiKey: '' })).toThrow()
  })

  it('asks for low-latency streaming transcription', () => {
    const body = createBotBody(input)
    expect(body.recording_config.transcript.provider.recallai_streaming).toEqual({ mode: 'prioritize_low_latency', language_code: 'en' })
    expect(body.recording_config.realtime_endpoints).toEqual([{ type: 'webhook', url: 'https://x/hook', events: ['transcript.data', 'participant_events.speech_on', 'participant_events.speech_off'] }])
  })
})

describe('recordings made on a computer', () => {
  it('are transcribed like a bot call, and hand back the token for one recording', async () => {
    const upload = { id: 'up-1', upload_token: 'tok', recording_id: null }
    const { fn, seen } = fakeFetch([json(upload, 201), json(upload), json(upload, 201)])
    const recall = new RecallClient({ apiKey: 'key_123', fetch: fn })
    const hook = 'https://api.example/hook?token=s'
    expect(await recall.createSdkUpload({ transcriptWebhookUrl: hook, metadata: { org: 'o1' } })).toEqual(upload)
    expect(await recall.getSdkUpload('up-1')).toEqual(upload)
    expect(seen.map((s) => `${s.init.method} ${s.url}`)).toEqual(['POST https://us-west-2.recall.ai/api/v1/sdk_upload/', 'GET https://us-west-2.recall.ai/api/v1/sdk_upload/up-1/'])
    await recall.createSdkUpload({ transcriptWebhookUrl: hook, chatMessage: 'Recording' })
    expect(JSON.parse(String(seen[2]!.init.body))).toMatchObject({ _chat_compliance_message: 'Recording' })
    const bot = createBotBody({ meetingUrl: 'https://meet.google.com/abc-defg-hij', botName: 'N', joinAt: new Date(), transcriptWebhookUrl: hook })
    const config = { ...bot.recording_config, realtime_endpoints: [...bot.recording_config.realtime_endpoints, { type: 'desktop_sdk_callback', events: ['participant_events.join'] }] }
    expect(JSON.parse(String(seen[0]!.init.body))).toEqual({ metadata: { org: 'o1' }, recording_config: config })
  })

  it("records only sound, and tells of nobody joining, for the computer's own sound", async () => {
    const { fn, seen } = fakeFetch([json({ id: 'up-1', upload_token: 't', recording_id: null })])
    const hook = 'https://x.test/hook'
    await new RecallClient({ apiKey: 'k', fetch: fn }).createSdkUpload({ transcriptWebhookUrl: hook, soundOnly: true })
    const bot = createBotBody({ meetingUrl: 'https://meet.google.com/abc-defg-hij', botName: 'N', joinAt: new Date(), transcriptWebhookUrl: hook })
    expect(JSON.parse(String(seen[0]!.init.body)).recording_config).toEqual({ ...bot.recording_config, audio_mixed_mp3: {}, video_mixed_mp4: null })
  })
})

describe('who joined', () => {
  it('reads the list behind the recording without the API key, and gives null when there is none', async () => {
    const people = [{ id: 1, name: 'Dana Owner', is_host: false }]
    const { fn, seen } = fakeFetch([json({ id: 'r', media_shortcuts: { participant_events: { data: { participants_download_url: 'https://files.test/p' } } } }), json(people), json({ id: 'r', media_shortcuts: { participant_events: null } })])
    const c = new RecallClient({ apiKey: 'k', fetch: fn })
    expect(await c.getParticipants('r')).toEqual(people)
    expect(seen[1]!.url).toBe('https://files.test/p')
    expect(JSON.stringify(seen[1]!.init ?? {})).not.toContain('k')
    expect(await c.getParticipants('r')).toBeNull()
  })

  it('knows a notetaker by a whole word, not by letters in a name', () => {
    for (const name of ['Acme Notetaker', "Sam's Otter.ai", 'Read.ai', 'tl;dv Recorder']) expect(isNotetaker(name), name).toBe(true)
    for (const name of ['Pat Abbott', 'Dana Owner', '']) expect(isNotetaker(name), name).toBe(false)
  })
})

describe('other bot calls', () => {
  it('deletes a bot and surfaces errors', async () => {
    const { fn, seen } = fakeFetch([new Response(null, { status: 204 }), json({ detail: 'nope' }, 400)])
    const c = new RecallClient({ apiKey: 'k', fetch: fn })
    await c.deleteBot('bot_1')
    expect(seen.map((s) => `${s.init.method} ${s.url}`)).toEqual(['DELETE https://us-west-2.recall.ai/api/v1/bot/bot_1/'])
    await expect(c.getRecording('bot_1')).rejects.toMatchObject({ status: 400, body: { detail: 'nope' } })
  })

  it('retries 429 after Retry-After and gives up on other errors at once', async () => {
    const waits: number[] = []
    const { fn, seen } = fakeFetch([json({}, 429, { 'retry-after': '2' }), json({ id: 'b' })])
    const c = new RecallClient({ apiKey: 'k', fetch: fn, sleep: async (ms) => void waits.push(ms) })
    expect(await c.getRecording('b')).toEqual({ id: 'b' })
    expect(waits).toEqual([2000])
    expect(seen).toHaveLength(2)
    const bad = fakeFetch([json({}, 401), json({ id: 'b' })])
    await expect(new RecallClient({ apiKey: 'k', fetch: bad.fn, sleep: noSleep }).getRecording('b')).rejects.toBeInstanceOf(RecallError)
    expect(bad.seen).toHaveLength(1)
  })

  it('stops after four tries on repeated 503', async () => {
    const f = fakeFetch([json({}, 503), json({}, 503), json({}, 503), json({}, 503), json({ id: 'b' })])
    await expect(new RecallClient({ apiKey: 'k', fetch: f.fn, sleep: noSleep }).getRecording('b')).rejects.toMatchObject({ status: 503 })
    expect(f.seen).toHaveLength(4)
  })

  it('creates and reads transcripts, downloads one', async () => {
    const parts = [{ participant: { id: 1, name: 'Ana' }, words: [{ text: 'Hi' }, { text: '.' }] }]
    const { fn, seen } = fakeFetch([json({ id: 't1' }), json({ id: 't1' }), json(parts), new Response('x', { status: 403 })])
    const c = new RecallClient({ apiKey: 'k', fetch: fn })
    await c.createTranscript('r1')
    await c.getTranscript('t1')
    expect(await c.downloadTranscript('https://signed/t')).toEqual(parts)
    await expect(c.downloadTranscript('https://signed/t')).rejects.toMatchObject({ status: 403 })
    expect(seen[0]!.url).toContain('/recording/r1/create_transcript/')
    expect(seen[2]!.init).toBeUndefined()
  })
})

describe('meeting platforms', () => {
  it('matches Zoom, Meet and every Teams host on the hostname, not a substring', () => {
    expect(meetingPlatform('https://us02web.zoom.us/j/123')).toBe('zoom')
    expect(meetingPlatform('https://meet.google.com/abc-defg-hij')).toBe('google_meet')
    expect(meetingPlatform('https://teams.microsoft.com/l/meetup-join/x')).toBe('microsoft_teams')
    expect(meetingPlatform('https://teams.live.com/meet/9387?p=abc')).toBe('microsoft_teams')
    expect(meetingPlatform('https://teams.cloud.microsoft/meet/1')).toBe('microsoft_teams')
  })
  it('rejects non-meeting URLs', () => {
    expect(meetingPlatform('https://zoom.us.evil.example/j/1')).toBeNull()
    expect(meetingPlatform('https://example.com/zoom.us')).toBeNull()
    expect(meetingPlatform('not a link')).toBeNull()
    expect(isMeetingLink('https://example.com')).toBe(false)
    expect(isMeetingLink('https://meet.google.com/abc-defg-hij')).toBe(true)
  })
})

describe('transcript events', () => {
  it('joins words into one utterance with the speaker', () => {
    const r = utteranceFrom({
      event: 'transcript.data',
      data: {
        data: {
          words: [{ text: 'About', start_timestamp: { relative: 12.5 } }, { text: '60' }, { text: 'calls' }, { text: 'a' }, { text: 'month' }, { text: '.' }],
          participant: { id: 2, name: 'Marcus Reed', is_host: false },
        },
        bot: { id: 'bot_1' },
      },
    })
    expect(r).toEqual({ botId: 'bot_1', utterance: { speakerId: 2, speaker: 'Marcus Reed', isHost: false, text: 'About 60 calls a month.', at: 12.5, email: null } })
  })
  it('lowercases the email and names an unnamed speaker', () => {
    const r = utteranceFrom({ event: 'transcript.data', data: { data: { words: [{ text: 'Yes' }], participant: { id: 4, email: ' Ana@Example.COM ', is_host: true } } } })
    expect(r?.utterance).toMatchObject({ speaker: 'Speaker 4', email: 'ana@example.com', isHost: true, at: 0 })
  })
  it('ignores other events and empty utterances', () => {
    expect(utteranceFrom({ event: 'participant_events.join' })).toBeNull()
    expect(utteranceFrom({ event: 'transcript.data', data: { data: { words: [] } } })).toBeNull()
    expect(utteranceFrom(null)).toBeNull()
  })
  it('renders a downloaded transcript as Name: words lines', () => {
    expect(spokenLines([{ participant: { id: 1, name: ' Ana ' }, words: [{ text: 'Hello' }, { text: ',' }, { text: 'there' }] }, { participant: { id: 2 }, words: [] }, { participant: { id: 3 }, words: [{ text: 'Ok' }] }])).toEqual([{ speaker: 'Ana', isHost: false, text: 'Hello, there', at: 0 }, { speaker: 'Speaker 3', isHost: false, text: 'Ok', at: 0 }])
  })
})

describe('Recall webhook verification', () => {
  const payload = JSON.stringify({ event: 'transcript.data' })
  const now = () => Math.floor(Date.now() / 1000)
  const headersFor = (ts: number, sig: string, prefix = 'webhook') => ({ [`${prefix}-id`]: 'msg_1', [`${prefix}-timestamp`]: String(ts), [`${prefix}-signature`]: sig })

  it('accepts a correctly signed request, with webhook or svix headers', () => {
    const ts = now()
    const sig = signRecallWebhook(SECRET, 'msg_1', ts, payload)
    expect(verifyRecallWebhook(SECRET, headersFor(ts, sig), payload)).toBe(true)
    expect(verifyRecallWebhook(SECRET, headersFor(ts, sig, 'svix'), payload)).toBe(true)
  })
  it('refuses a missing signature, missing headers and a bad signature', () => {
    const ts = now()
    const sig = signRecallWebhook(SECRET, 'msg_1', ts, payload)
    expect(verifyRecallWebhook(SECRET, { 'webhook-id': 'msg_1', 'webhook-timestamp': String(ts) }, payload)).toBe(false)
    expect(verifyRecallWebhook(SECRET, {}, payload)).toBe(false)
    expect(verifyRecallWebhook(SECRET, headersFor(ts, 'v1,AAAA'), payload)).toBe(false)
    expect(verifyRecallWebhook(SECRET, headersFor(ts, sig), payload + ' ')).toBe(false)
    expect(verifyRecallWebhook(SECRET, headersFor(ts, sig), null)).toBe(false)
  })
  it('refuses a signature from another secret, an unusable secret and an old timestamp', () => {
    const ts = now()
    const other = 'whsec_' + Buffer.from('another-secret-bytes-0123456789ab').toString('base64')
    expect(verifyRecallWebhook(SECRET, headersFor(ts, signRecallWebhook(other, 'msg_1', ts, payload)), payload)).toBe(false)
    expect(verifyRecallWebhook('', headersFor(ts, signRecallWebhook(SECRET, 'msg_1', ts, payload)), payload)).toBe(false)
    const old = ts - 3600
    expect(verifyRecallWebhook(SECRET, headersFor(old, signRecallWebhook(SECRET, 'msg_1', old, payload)), payload)).toBe(false)
  })
})

describe('speechFrom', () => {
  it('reads speech_on and speech_off, and ignores other events and incomplete ones', () => {
    const ev = (event: string, data: unknown) => ({ event, data: { bot: { id: 'b1' }, data } })
    expect(speechFrom(ev('participant_events.speech_on', { participant: { id: 2, name: ' Dana ' }, timestamp: { relative: 12.5 } }))).toEqual({ participantId: 2, name: 'Dana', on: true, at: 12.5 })
    expect(speechFrom(ev('participant_events.speech_off', { participant: { id: 3, name: null }, timestamp: { relative: 4 } }))).toEqual({ participantId: 3, name: 'Speaker 3', on: false, at: 4 })
    expect(speechFrom(ev('participant_events.speech_on', { participant: { id: 2 } }))).toBeNull()
    expect(speechFrom(ev('transcript.data', {}))).toBeNull()
    expect(speechFrom(null)).toBeNull()
  })
})

describe('recordings', () => {
  it('reads one with its media, and deletes it', async () => {
    const { fn, seen } = fakeFetch([json({ id: 'r1', media_shortcuts: { video_mixed: { data: { download_url: 'https://media.test/r1.mp4' } } } }), new Response(null, { status: 204 })])
    const client = new RecallClient({ apiKey: 'k', fetch: fn })
    expect((await client.getRecording('r1')).media_shortcuts?.video_mixed?.data?.download_url).toBe('https://media.test/r1.mp4')
    await client.deleteRecording('r1')
    expect(seen.map((s) => [s.init.method, s.url])).toEqual([
      ['GET', 'https://us-west-2.recall.ai/api/v1/recording/r1/'],
      ['DELETE', 'https://us-west-2.recall.ai/api/v1/recording/r1/'],
    ])
  })
})
