import { describe, expect, it } from 'vitest'
import { RecallClient, type RecallCalendarEvent, type RecordRule, decide, deduplicationKey, eventFacts, looksLikeSalesCall, sameMeeting } from '../src'

const OWNER = 'rep@agency.example'
const RULE: RecordRule = { kind: 'external', tag: '[notetaker]', internalDomains: ['agency.example'] }
const hours = (h: number) => new Date(Date.now() + h * 3600_000).toISOString()

/** A Google Calendar event as Recall syncs it. */
function gEvent(over: Partial<RecallCalendarEvent> & { attendees?: { email: string; displayName?: string; self?: boolean; responseStatus?: string }[]; summary?: string; status?: string } = {}): RecallCalendarEvent {
  const { attendees, summary, status, ...rest } = over
  return {
    id: 'ev_1',
    calendar_id: 'cal_1',
    start_time: hours(2),
    end_time: hours(3),
    meeting_url: 'https://meet.google.com/abc-defg-hij',
    meeting_platform: 'google_meet',
    is_deleted: false,
    bots: [],
    raw: {
      summary: summary ?? 'Intro call',
      status: status ?? 'confirmed',
      attendees: attendees ?? [
        { email: OWNER, self: true, responseStatus: 'accepted' },
        { email: 'owner@roofing.example', displayName: 'Dana Roofer', responseStatus: 'accepted' },
      ],
    },
    ...rest,
  }
}

describe('the calendar opt-in rule', () => {
  it('records a future external meeting with a link', () => {
    expect(decide(gEvent(), OWNER, RULE)).toEqual({ record: true })
  })
  it('skips past, deleted, cancelled, link-free, declined and internal-only events', () => {
    expect(decide(gEvent({ start_time: hours(-3), end_time: hours(-2) }), OWNER, RULE)).toEqual({ record: false, reason: 'past' })
    expect(decide(gEvent({ is_deleted: true }), OWNER, RULE)).toEqual({ record: false, reason: 'deleted' })
    expect(decide(gEvent({ status: 'cancelled' }), OWNER, RULE)).toEqual({ record: false, reason: 'cancelled' })
    expect(decide(gEvent({ meeting_url: null }), OWNER, RULE)).toEqual({ record: false, reason: 'no_link' })
    expect(decide(gEvent({ meeting_url: 'https://example.com/room' }), OWNER, RULE)).toEqual({ record: false, reason: 'no_link' })
    const declined = gEvent({ attendees: [{ email: OWNER, self: true, responseStatus: 'declined' }, { email: 'owner@roofing.example' }] })
    expect(decide(declined, OWNER, RULE)).toEqual({ record: false, reason: 'declined' })
    const internal = gEvent({ attendees: [{ email: OWNER, self: true }, { email: 'sam@agency.example' }] })
    expect(decide(internal, OWNER, RULE)).toEqual({ record: false, reason: 'internal_only' })
  })
  it('says a meeting is off before it says it has no link', () => {
    const phone = (over: Parameters<typeof gEvent>[0]) => gEvent({ meeting_url: null, ...over })
    expect(decide(phone({ status: 'cancelled' }), OWNER, RULE)).toEqual({ record: false, reason: 'cancelled' })
    expect(decide(phone({ attendees: [{ email: OWNER, self: true, responseStatus: 'declined' }, { email: 'a@b.example' }] }), OWNER, RULE)).toEqual({ record: false, reason: 'declined' })
    expect(decide(phone({ attendees: [{ email: OWNER, self: true }] }), OWNER, RULE)).toEqual({ record: false, reason: 'internal_only' })
  })
  it('counts a meeting as off when every outside guest declined, not when one did', () => {
    const guests = (...answers: string[]) => gEvent({ attendees: [{ email: OWNER, self: true }, ...answers.map((responseStatus, i) => ({ email: `g${i}@client.example`, responseStatus }))] })
    expect(decide(guests('declined'), OWNER, RULE)).toEqual({ record: false, reason: 'guest_declined' })
    expect(decide(guests('declined', 'accepted'), OWNER, RULE)).toEqual({ record: true })
  })
  it('reads the invite text and all-day events from Google and Outlook', () => {
    const google = eventFacts({ raw: { summary: 'Call', description: 'Website: acme.example', location: '+1 555 0100' } }, OWNER)
    expect(google).toMatchObject({ details: 'Website: acme.example\n+1 555 0100', description: 'Website: acme.example', allDay: false })
    expect(eventFacts({ raw: { summary: 'Trip', start: { date: '2026-12-20' } } }, OWNER).allDay).toBe(true)
    const outlook = eventFacts({ raw: { subject: 'Call', body: { content: '<p>Website: acme.example</p>' }, bodyPreview: 'x', location: { displayName: 'Office' }, isAllDay: false, attendees: [{ emailAddress: { address: 'a@b.example' }, status: { response: 'declined' } }] } }, OWNER)
    expect(outlook).toMatchObject({ details: '<p>Website: acme.example</p>\nOffice', description: '<p>Website: acme.example</p>', guests: [{ email: 'a@b.example', declined: true }] })
    expect(looksLikeSalesCall({ seriesId: null, allDay: true }, [{ email: 'a@b.example', name: null }])).toBe(false)
  })
  it('follows the tagged and off rules', () => {
    const tagged: RecordRule = { ...RULE, kind: 'tagged' }
    expect(decide(gEvent(), OWNER, tagged)).toEqual({ record: false, reason: 'not_tagged' })
    expect(decide(gEvent({ summary: 'Intro [Notetaker]' }), OWNER, tagged)).toEqual({ record: true })
    expect(decide(gEvent(), OWNER, { ...RULE, kind: 'off' })).toEqual({ record: false, reason: 'rule_off' })
  })
  it('reads Outlook events', () => {
    const outlook = gEvent({
      meeting_url: 'https://teams.microsoft.com/l/meetup-join/19%3ameeting_abc%40thread.v2/0?context=x',
      raw: { subject: 'Discovery', isCancelled: false, responseStatus: { response: 'organizer' }, attendees: [{ emailAddress: { address: 'Ana@Client.example', name: 'Ana Ruiz' }, type: 'required' }, { emailAddress: { address: 'room@agency.example' }, type: 'resource' }] },
    })
    expect(eventFacts(outlook, OWNER)).toEqual({ title: 'Discovery', cancelled: false, ownerResponse: 'organizer', guests: [{ email: 'ana@client.example', name: 'Ana Ruiz' }], seriesId: null, details: '', description: '', allDay: false })
    expect(decide(outlook, OWNER, RULE)).toEqual({ record: true })
  })
  it('reads the recurring series of Google and Outlook events', () => {
    const google = gEvent()
    google.raw = { ...(google.raw as object), recurringEventId: 'g-series' }
    expect(eventFacts(google, OWNER).seriesId).toBe('g-series')
    expect(eventFacts(gEvent(), OWNER).seriesId).toBeNull()
    expect(eventFacts(gEvent({ raw: { subject: 'Weekly', seriesMasterId: 'o-series' } }), OWNER).seriesId).toBe('o-series')
  })
  it("uses Recall's deduplicate-all key and matches a meeting by link and start minute", () => {
    expect(deduplicationKey({ start_time: '2026-12-20T17:00:00Z', meeting_url: 'https://meet.google.com/abc' })).toBe('2026-12-20T17:00:00Z-https://meet.google.com/abc')
    const at = Date.parse('2026-12-20T17:00:00Z')
    expect(sameMeeting({ url: 'https://meet.google.com/abc/?authuser=1', at }, { url: 'https://MEET.google.com/abc', at: at + 30_000 })).toBe(true)
    expect(sameMeeting({ url: 'https://meet.google.com/abc', at }, { url: 'https://meet.google.com/abc', at: at + 3600_000 })).toBe(false)
  })
})

describe('Calendar V2 client', () => {
  function recorded(answers: { status: number; body: unknown }[]) {
    const seen: { method: string; url: string; body: unknown }[] = []
    const fetch = (async (url: string, init: RequestInit) => {
      seen.push({ method: String(init.method), url, body: init.body ? JSON.parse(String(init.body)) : undefined })
      const a = answers.shift()!
      return new Response(JSON.stringify(a.body), { status: a.status })
    }) as typeof globalThis.fetch
    return { client: new RecallClient({ apiKey: 'k', region: 'us-west-2', fetch, sleep: async () => {} }), seen }
  }

  it('creates a calendar with the refresh token and metadata', async () => {
    const { client, seen } = recorded([{ status: 201, body: { id: 'cal_1', platform: 'google_calendar', platform_email: OWNER, status: 'connecting' } }])
    expect((await client.createCalendar({ platform: 'google_calendar', oauthClientId: 'cid', oauthClientSecret: 'cs', oauthRefreshToken: 'rt', metadata: { org: 'o1' } })).id).toBe('cal_1')
    expect(seen[0]).toEqual({
      method: 'POST',
      url: 'https://us-west-2.recall.ai/api/v2/calendars/',
      body: { platform: 'google_calendar', oauth_client_id: 'cid', oauth_client_secret: 'cs', oauth_refresh_token: 'rt', metadata: { org: 'o1' } },
    })
  })

  it('pages through events and refuses a next link to another host', async () => {
    const page2 = 'https://us-west-2.recall.ai/api/v2/calendar-events/?cursor=2'
    const { client, seen } = recorded([
      { status: 200, body: { next: page2, results: [gEvent({ id: 'a' })] } },
      { status: 200, body: { next: null, results: [gEvent({ id: 'b' })] } },
    ])
    const events = await client.listCalendarEvents('cal_1', { startsAfter: '2026-12-20T00:00:00Z' })
    expect(events.map((e) => e.id)).toEqual(['a', 'b'])
    expect(seen.map((s) => s.url)).toEqual(['https://us-west-2.recall.ai/api/v2/calendar-events/?calendar_id=cal_1&start_time__gte=2026-12-20T00%3A00%3A00Z', page2])

    const evil = recorded([{ status: 200, body: { next: 'https://evil.example/steal', results: [] } }])
    await expect(evil.client.listCalendarEvents('cal_1')).rejects.toThrow('outside the configured region')
  })

  it('retries a 409 on an event bot change, as Recall documents', async () => {
    const { client, seen } = recorded([
      { status: 409, body: {} },
      { status: 200, body: gEvent({ bots: [{ bot_id: 'bot_1', start_time: hours(2), deduplication_key: 'k', meeting_url: 'x' }] }) },
    ])
    expect((await client.scheduleCalendarEventBot('ev_1', 'k', { bot_name: 'N' })).bots[0]!.bot_id).toBe('bot_1')
    expect(seen).toHaveLength(2)
    expect(seen[0]!.body).toEqual({ deduplication_key: 'k', bot_config: { bot_name: 'N' } })
  })
})

describe('which meetings look like sales calls', () => {
  const g = (email: string) => ({ email, name: null })
  const gmail = (email: string) => email.endsWith('@gmail.com')
  it('takes one to three guests from one company, not in a series', () => {
    expect(looksLikeSalesCall({ seriesId: null, allDay: false }, [g('katrena@4321founder.com')])).toBe(true)
    expect(looksLikeSalesCall({ seriesId: null, allDay: false }, [g('a@acme.com'), g('b@acme.com'), g('c@acme.com')])).toBe(true)
    expect(looksLikeSalesCall({ seriesId: null, allDay: false }, [g('pat@gmail.com')], gmail)).toBe(true)
  })
  it('leaves out group events, several companies and recurring meetings', () => {
    const seven = ['jmoore@repupgrade.com', 'a@one.com', 'b@two.com', 'c@three.com', 'd@four.com', 'e@five.com', 'f@six.com'].map(g)
    expect(looksLikeSalesCall({ seriesId: null, allDay: false }, seven)).toBe(false)
    expect(looksLikeSalesCall({ seriesId: null, allDay: false }, [g('a@acme.com'), g('b@other.com')])).toBe(false)
    expect(looksLikeSalesCall({ seriesId: null, allDay: false }, [g('a@gmail.com'), g('b@gmail.com')], gmail)).toBe(false)
    expect(looksLikeSalesCall({ seriesId: 'weekly', allDay: false }, [g('coach@acme.com')])).toBe(false)
    expect(looksLikeSalesCall({ seriesId: null, allDay: false }, [])).toBe(false)
  })
})
