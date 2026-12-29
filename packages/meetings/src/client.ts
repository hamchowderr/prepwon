import type { TranscriptPart } from './transcript'

/**
 * A small Recall.ai client for bots, recordings and transcripts. Recall publishes no
 * server SDK for Node. Bots use the v1 API with the v1.11 schema (`recording_config`).
 * Docs: https://docs.recall.ai/reference/bot_create
 * Nothing here reads the environment: the key, region and fetch come from the caller.
 */
export type RecallRegion = 'us-west-2' | 'us-east-1' | 'eu-central-1' | 'ap-northeast-1'

export type RecallClientOptions = {
  apiKey: string
  /** Picks https://<region>.recall.ai. Default us-west-2. Ignored when `baseUrl` is set. */
  region?: RecallRegion
  /** Overrides the host, e.g. `https://us-east-1.recall.ai`. No trailing path. */
  baseUrl?: string
  fetch?: typeof fetch
  /** Backoff wait between retries. Injectable so tests do not sleep. */
  sleep?: (ms: number) => Promise<void>
}

export type CreateBotInput = {
  meetingUrl: string
  botName: string
  /** When the bot joins. More than 10 minutes ahead makes a scheduled bot, which is never late. */
  joinAt: Date
  /** Where Recall posts finalized utterances (transcript.data). */
  transcriptWebhookUrl: string
  metadata?: Record<string, string>
}

export type CreateSdkUploadInput = {
  /** Where Recall posts finalized utterances (transcript.data). */
  transcriptWebhookUrl: string
  metadata?: Record<string, string>
  /** Posted in the meeting's chat, in the name of the person recording, once recording starts. */
  chatMessage?: string
  /** The computer's own sound, with no meeting to film or to tell who joins. */
  soundOnly?: boolean
}

/** One recording made on a computer. The desktop app records with `upload_token`, which works for this recording only. */
export type RecallSdkUpload = {
  id: string
  upload_token: string
  recording_id: string | null
  status?: { code: 'pending' | 'recording_started' | 'recording_ended' | 'uploading' | 'complete' | 'failed'; updated_at: string }
}

export type RecallBot = {
  id: string
  join_at?: string | null
  status_changes?: { code: string; created_at: string }[]
  recordings?: { id: string; media_shortcuts?: { transcript?: { id: string; data?: { download_url?: string } } | null } }[]
}

type RecallMedia = { data?: { download_url?: string | null } | null } | null

/** A recording. The download URLs are signed, need no API key and end after a while: ask again for a fresh one. */
export type RecallRecording = {
  id: string
  media_shortcuts?: { audio_mixed?: RecallMedia; video_mixed?: RecallMedia; participant_events?: { data?: { participants_download_url?: string | null } | null } | null } | null
}

/** Someone who was in the meeting. `name` is null when the platform gave none. */
export type RecallParticipant = { id: number; name: string | null; is_host: boolean | null }

/** A Calendar V2 calendar: one connected Google or Outlook mailbox. */
export type RecallCalendar = {
  id: string
  platform: CalendarPlatform
  platform_email: string | null
  status: string
  metadata?: Record<string, string>
}

export type CalendarPlatform = 'google_calendar' | 'microsoft_outlook'

/** A Calendar V2 event. `raw` is the provider's own event (Google Calendar or Microsoft Graph). */
export type RecallCalendarEvent = {
  id: string
  calendar_id: string
  start_time: string
  end_time: string
  meeting_url: string | null
  meeting_platform: string | null
  is_deleted: boolean
  updated_at?: string
  raw: unknown
  bots: { bot_id: string; start_time: string; deduplication_key: string; meeting_url: string }[]
}

export type CreateCalendarInput = {
  platform: CalendarPlatform
  oauthClientId: string
  oauthClientSecret: string
  oauthRefreshToken: string
  metadata?: Record<string, string>
}

type Page<T> = { next: string | null; results: T[] }

export type RecallTranscript = { id: string; data?: { download_url?: string | null }; status?: { code?: string } }

export class RecallError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly body: unknown,
  ) {
    super(message)
  }
}

export class RecallClient {
  /** https://<region>.recall.ai */
  readonly host: string
  private readonly apiKey: string
  private readonly fetchImpl: typeof fetch
  private readonly sleep: (ms: number) => Promise<void>

  constructor(options: RecallClientOptions) {
    if (!options.apiKey) throw new Error('RecallClient needs an apiKey')
    this.apiKey = options.apiKey
    this.host = (options.baseUrl ?? `https://${options.region ?? 'us-west-2'}.recall.ai`).replace(/\/+$/, '')
    this.fetchImpl = options.fetch ?? fetch
    this.sleep = options.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)))
  }

  /** The v1 base, for callers that log or test request URLs. */
  get base(): string {
    return `${this.host}/api/v1`
  }

  /**
   * One API call under /api/v1. 429 waits for Retry-After; 503 and 507 (ad-hoc bot pool
   * empty) back off with jitter. Other errors throw at once. Bot creation is retried only on
   * those answers, where Recall created nothing.
   */
  private async call<T>(method: string, path: string, body?: unknown, attempts = 4, retry409 = false): Promise<T> {
    // Calendar V2 lives under /api/v2, and a page's `next` link is a full URL on the same host.
    const absolute = /^https?:\/\//i.test(path)
    if (absolute && !path.startsWith(`${this.host}/`)) throw new Error('Refusing a Recall request outside the configured region')
    const url = absolute ? path : path.startsWith('/api/') ? `${this.host}${path}` : `${this.base}${path}`
    for (let attempt = 1; ; attempt++) {
      const res = await this.fetchImpl(url, {
        method,
        headers: { Authorization: this.apiKey, accept: 'application/json', 'content-type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
      })
      const text = await res.text()
      const json = text ? safeJson(text) : null
      if (res.ok) return json as T
      // 409 is retried only where Recall documents it: parallel changes to one calendar event's bot.
      const retryable = res.status === 429 || res.status === 503 || res.status === 507 || (retry409 && res.status === 409)
      if (!retryable || attempt >= attempts) throw new RecallError(`Recall ${method} ${absolute ? new URL(path).pathname : path.split('?')[0]} failed (${res.status})`, res.status, json ?? text)
      const after = Number(res.headers.get('retry-after'))
      const wait = res.status === 507 ? 30_000 : 1000 * 2 ** (attempt - 1)
      await this.sleep(Number.isFinite(after) && after > 0 ? after * 1000 : wait + Math.random() * 500)
    }
  }

  /**
   * Calendar V2: connects a user's primary calendar with their OAuth refresh token.
   * https://docs.recall.ai/reference/calendars_create
   */
  createCalendar(input: CreateCalendarInput): Promise<RecallCalendar> {
    return this.call('POST', '/api/v2/calendars/', {
      platform: input.platform,
      oauth_client_id: input.oauthClientId,
      oauth_client_secret: input.oauthClientSecret,
      oauth_refresh_token: input.oauthRefreshToken,
      metadata: input.metadata ?? {},
    })
  }

  /** Calendar V2: a new refresh token for a calendar that disconnected (the user signed in again). */
  updateCalendarToken(calendarId: string, oauthRefreshToken: string): Promise<RecallCalendar> {
    return this.call('PATCH', `/api/v2/calendars/${encodeURIComponent(calendarId)}/`, { oauth_refresh_token: oauthRefreshToken })
  }

  getCalendar(calendarId: string): Promise<RecallCalendar> {
    return this.call('GET', `/api/v2/calendars/${encodeURIComponent(calendarId)}/`)
  }

  /** Disconnects a calendar; Recall unschedules the bots its events had. */
  deleteCalendar(calendarId: string): Promise<unknown> {
    return this.call('DELETE', `/api/v2/calendars/${encodeURIComponent(calendarId)}/`)
  }

  /**
   * Calendar V2: a calendar's events, following each page's `next` link. `updatedSince` is
   * the `last_updated_ts` of a calendar.sync_events webhook; `startsAfter` lists upcoming ones.
   */
  async listCalendarEvents(calendarId: string, filter: { updatedSince?: string; startsAfter?: string } = {}): Promise<RecallCalendarEvent[]> {
    const q = new URLSearchParams({ calendar_id: calendarId })
    if (filter.updatedSince) q.set('updated_at__gte', filter.updatedSince)
    if (filter.startsAfter) q.set('start_time__gte', filter.startsAfter)
    const out: RecallCalendarEvent[] = []
    let next: string | null = `/api/v2/calendar-events/?${q}`
    while (next) {
      const page: Page<RecallCalendarEvent> = await this.call('GET', next)
      out.push(...page.results)
      next = page.next
    }
    return out
  }

  /**
   * Calendar V2: schedules (or reschedules) the bot for an event. Recall fills meeting_url
   * and join_at from the event; one deduplication key shares one bot across calendars.
   * The whole bot config goes every time: this endpoint has no partial update.
   */
  scheduleCalendarEventBot(eventId: string, deduplicationKey: string, botConfig: Record<string, unknown>): Promise<RecallCalendarEvent> {
    return this.call('POST', `/api/v2/calendar-events/${encodeURIComponent(eventId)}/bot/`, { deduplication_key: deduplicationKey, bot_config: botConfig }, 4, true)
  }

  /** Calendar V2: unlinks the event's bot; Recall deletes the bot once no event links it. */
  deleteCalendarEventBot(eventId: string): Promise<RecallCalendarEvent> {
    return this.call('DELETE', `/api/v2/calendar-events/${encodeURIComponent(eventId)}/bot/`, undefined, 4, true)
  }

  /** Schedules (or, under 10 minutes out, sends) a bot with low-latency streaming transcription. */
  createBot(input: CreateBotInput): Promise<RecallBot> {
    return this.call('POST', '/bot/', createBotBody(input))
  }

  /** Makes the upload one computer recording goes to. https://docs.recall.ai/reference/sdk_upload_create */
  createSdkUpload(input: CreateSdkUploadInput): Promise<RecallSdkUpload> {
    const config = recordingConfig(input.transcriptWebhookUrl)
    return this.call('POST', '/sdk_upload/', {
      metadata: input.metadata ?? {},
      recording_config: input.soundOnly
        ? { ...config, audio_mixed_mp3: {}, video_mixed_mp4: null }
        : // The app itself hears who joins, so the rep can ask them too.
          { ...config, realtime_endpoints: [...config.realtime_endpoints, { type: 'desktop_sdk_callback', events: ['participant_events.join'] }] },
      // https://docs.recall.ai/docs/desktop-sdk#send-a-compliance-message-in-meeting-chat
      ...(input.chatMessage && { _chat_compliance_message: input.chatMessage }),
    })
  }

  getSdkUpload(uploadId: string): Promise<RecallSdkUpload> {
    return this.call('GET', `/sdk_upload/${encodeURIComponent(uploadId)}/`)
  }

  /** Removes a scheduled bot that has not started joining. */
  deleteBot(botId: string): Promise<unknown> {
    return this.call('DELETE', `/bot/${encodeURIComponent(botId)}/`)
  }

  getRecording(recordingId: string): Promise<RecallRecording> {
    return this.call('GET', `/recording/${encodeURIComponent(recordingId)}/`)
  }

  /** Everyone who was in a recorded meeting, or null when Recall has no list. https://docs.recall.ai/docs/download-schemas */
  async getParticipants(recordingId: string): Promise<RecallParticipant[] | null> {
    const url = (await this.getRecording(recordingId)).media_shortcuts?.participant_events?.data?.participants_download_url
    if (!url) return null
    const res = await this.fetchImpl(url)
    if (!res.ok) throw new RecallError(`Participants download failed (${res.status})`, res.status, null)
    return (await res.json()) as RecallParticipant[]
  }

  /** Deletes a recording and all its media at Recall, for good. */
  deleteRecording(recordingId: string): Promise<unknown> {
    return this.call('DELETE', `/recording/${encodeURIComponent(recordingId)}/`)
  }

  /** Post-meeting transcript of a finished recording, by Recall.ai Transcription. `metadata` comes back on its events. */
  createTranscript(recordingId: string, metadata?: Record<string, string>): Promise<RecallTranscript> {
    return this.call('POST', `/recording/${encodeURIComponent(recordingId)}/create_transcript/`, {
      provider: { recallai_async: { language_code: 'auto' } },
      diarization: { use_separate_streams_when_available: true },
      ...(metadata && { metadata }),
    })
  }

  getTranscript(transcriptId: string): Promise<RecallTranscript> {
    return this.call('GET', `/transcript/${encodeURIComponent(transcriptId)}/`)
  }

  /** The transcript JSON behind a transcript's download_url (a signed URL, no API key). */
  async downloadTranscript(url: string): Promise<TranscriptPart[]> {
    const res = await this.fetchImpl(url)
    if (!res.ok) throw new RecallError(`Transcript download failed (${res.status})`, res.status, null)
    return (await res.json()) as TranscriptPart[]
  }
}

/** Sent to the call's hook as they happen: finished lines, and who starts and stops talking. */
export const REALTIME_EVENTS = ['transcript.data', 'participant_events.speech_on', 'participant_events.speech_off'] as const

/** Other notetakers' names: when only these remain, the bot leaves. Case-insensitive substrings. */
export const NOTETAKER_NAMES = ['notetaker', 'recorder', 'assistant', 'copilot', 'otter', 'fireflies', 'fathom', 'read.ai', 'tl;dv', 'grain', 'fellow', 'gong', 'chorus', 'avoma', 'meetgeek', 'krisp', 'bot']

/** Whether a participant is a notetaker, by a whole word of its name, so a person called Abbott is not a bot. */
export function isNotetaker(name: string): boolean {
  const words = (s: string) => ` ${s.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean).join(' ')} `
  return NOTETAKER_NAMES.some((n) => words(name).includes(words(n)))
}

/**
 * When the bot leaves on its own (seconds). A call that nobody joins, or that only other
 * notetakers are left in, stops costing bot time within minutes instead of Recall's
 * 20-60 minute defaults. Teams ends any waiting room at 30 minutes on its side.
 */
export const AUTOMATIC_LEAVE = {
  waiting_room_timeout: 600,
  noone_joined_timeout: 600,
  everyone_left_timeout: { timeout: 30, activate_after: null },
  silence_detection: { timeout: 600, activate_after: 1200 },
  bot_detection: {
    using_participant_names: { matches: NOTETAKER_NAMES, activate_after: 300, timeout: 30 },
    using_participant_events: { activate_after: 900, timeout: 120 },
  },
} as const

/** Bots and computer recordings are transcribed the same way, and send live speech to the call's hook. */
function recordingConfig(transcriptWebhookUrl: string) {
  return {
    transcript: {
      // prioritize_accuracy delays transcripts by minutes; low latency is 1-3 s.
      provider: { recallai_streaming: { mode: 'prioritize_low_latency', language_code: 'en' } },
    },
    realtime_endpoints: [{ type: 'webhook', url: transcriptWebhookUrl, events: [...REALTIME_EVENTS] }],
  }
}

export function createBotBody(input: CreateBotInput) {
  return {
    meeting_url: input.meetingUrl,
    bot_name: input.botName,
    join_at: input.joinAt.toISOString(),
    metadata: input.metadata ?? {},
    automatic_leave: AUTOMATIC_LEAVE,
    recording_config: recordingConfig(input.transcriptWebhookUrl),
  }
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}
