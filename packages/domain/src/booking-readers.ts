/**
 * Ready-made readers for booking tools whose webhook carries the whole
 * booking. Each turns the tool's documented delivery into Prepwon's booking,
 * so the owner maps nothing by hand. Browser-safe: no Node imports.
 */
import { type BookingMapping, type IntakeResult, normalizeSite, readDelivery } from './booking-intake.ts'

/** What the delivery says happened to the booking. `ignored` is anything else the tool sends. */
export type BookingEvent = 'created' | 'moved' | 'cancelled' | 'ignored'

export interface ToolDelivery {
  event: BookingEvent
  /** The booking, or what it is missing. */
  result: IntakeResult
  /** The tool's id for the booking this delivery is about, prefixed with the tool (`calcom:abc`). */
  toolBookingId: string | null
  /** For a move that the tool sends as a new booking: the id of the booking it replaces. */
  replaces: string | null
}

export type ReadyTool = 'fluentbooking' | 'calendly' | 'gohighlevel' | 'calcom' | 'savvycal' | 'tidycal'

/** How the tool signs its deliveries, when the owner gives Prepwon the tool's signing secret. */
export type SignatureScheme =
  | { header: string; kind: 'hex' } // hex HMAC-SHA256 of the raw body
  | { header: string; kind: 'prefixed-hex'; prefix: string } // "sha256=" + hex HMAC-SHA256 of the raw body
  | { header: string; kind: 'timestamped'; maxAgeSeconds: number } // "t=<unix>,v1=<hex>" over "<t>.<raw body>"

export interface Reader {
  tool: ReadyTool
  /** Where the owner sets up the webhook, in plain steps for the screen. */
  setup: string
  signature: SignatureScheme | null
  read(body: unknown): ToolDelivery | null
}

type Obj = Record<string, unknown>
const obj = (v: unknown): Obj | null => (v !== null && typeof v === 'object' && !Array.isArray(v) ? (v as Obj) : null)
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])
const text = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : typeof v === 'number' ? String(v) : null)

/** A form answer that names a website (by its question) or is one. Questions win over values. */
export function websiteFromAnswers(answers: { label: string; value: unknown }[]): string | null {
  const asText = answers.map((a) => ({ label: a.label.toLowerCase(), value: text(a.value) })).filter((a) => a.value)
  const byLabel = asText.find((a) => /web\s*site|site|url|domain|web address/.test(a.label) && normalizeSite(a.value!))
  if (byLabel) return normalizeSite(byLabel.value!)
  const byValue = asText.find((a) => /^(https?:\/\/|www\.)/i.test(a.value!) && normalizeSite(a.value!))
  return byValue ? normalizeSite(byValue.value!) : null
}

/** A local wall time (`2026-12-20T10:00:00`) in an IANA zone, as UTC ISO; null when either is unusable. */
export function zonedToUtc(local: string, timeZone: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?/.exec(local)
  if (!m) return null
  const [y, mo, d, h, mi, s] = m.slice(1).map((x) => Number(x ?? 0)) as [number, number, number, number, number, number]
  const wall = Date.UTC(y, mo - 1, d, h, mi, s)
  let fmt: Intl.DateTimeFormat
  try {
    fmt = new Intl.DateTimeFormat('en-US', { timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })
  } catch {
    return null
  }
  const wallAt = (t: number) => {
    const p = Object.fromEntries(fmt.formatToParts(new Date(t)).map((x) => [x.type, x.value]))
    return Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day), Number(p.hour), Number(p.minute), Number(p.second))
  }
  // Two passes settle the zone's offset, daylight saving included.
  let t = wall - (wallAt(wall) - wall)
  t = wall - (wallAt(t) - t)
  return new Date(t).toISOString()
}

const MAPPING: BookingMapping = {
  prospectEmail: 'prospectEmail',
  prospectName: 'prospectName',
  firstName: 'firstName',
  lastName: 'lastName',
  website: 'website',
  meetingUrl: 'meetingUrl',
  startAt: 'startAt',
  bookingId: 'bookingId',
}

/** Reads the fields a reader picked out, with the same checks as a hand-made mapping. */
export function finish(
  tool: string,
  event: BookingEvent,
  fields: { email: unknown; name?: unknown; firstName?: unknown; lastName?: unknown; website: string | null; meetingUrl: unknown; startAt: string | null; id: unknown },
  replaces: unknown = null,
): ToolDelivery {
  const id = text(fields.id)
  const toolBookingId = id ? `${tool}:${id}` : null
  const normalized = {
    prospectEmail: text(fields.email),
    prospectName: text(fields.name),
    firstName: text(fields.firstName),
    lastName: text(fields.lastName),
    website: fields.website,
    meetingUrl: text(fields.meetingUrl),
    startAt: fields.startAt,
    bookingId: toolBookingId,
  }
  const prior = text(replaces)
  return { event, result: readDelivery(normalized, MAPPING), toolBookingId, replaces: prior ? `${tool}:${prior}` : null }
}

const calcom: Reader = {
  tool: 'calcom',
  setup: 'In Cal.com open Settings, Developer, Webhooks and add a webhook with this address. Pick Booking Created, Booking Rescheduled and Booking Cancelled. To have deliveries signed, set a secret there and paste it below.',
  signature: { header: 'x-cal-signature-256', kind: 'hex' },
  read(body) {
    const b = obj(body)
    const p = obj(b?.payload)
    if (!b || !p) return null
    const trigger = text(b.triggerEvent)
    const event: BookingEvent =
      trigger === 'BOOKING_CREATED' ? 'created' : trigger === 'BOOKING_RESCHEDULED' ? 'moved' : trigger === 'BOOKING_CANCELLED' || trigger === 'BOOKING_REJECTED' ? 'cancelled' : 'ignored'
    const guest = obj(arr(p.attendees)[0]) ?? {}
    const responses = obj(p.responses) ?? {}
    const answers = Object.entries(responses).map(([key, r]) => ({ label: `${key} ${text(obj(r)?.label) ?? ''}`, value: obj(r)?.value }))
    const meeting = text(obj(p.videoCallData)?.url) ?? text(obj(p.metadata)?.videoCallUrl) ?? (text(p.location)?.startsWith('https://') ? p.location : null)
    // A reschedule arrives as a new booking uid that names the one it replaces.
    return finish(
      'calcom',
      event,
      { email: guest.email, name: guest.name, firstName: guest.firstName, lastName: guest.lastName, website: websiteFromAnswers(answers), meetingUrl: meeting, startAt: text(p.startTime), id: p.uid },
      event === 'moved' ? (p.rescheduleUid ?? p.fromReschedule ?? null) : null,
    )
  },
}

const calendly: Reader = {
  tool: 'calendly',
  setup: "Calendly sends bookings to a webhook made through its API (on every plan). Create one for invitee.created and invitee.canceled with this address. The signing key you give it goes below, so Prepwon can check each delivery.",
  signature: { header: 'calendly-webhook-signature', kind: 'timestamped', maxAgeSeconds: 180 },
  read(body) {
    const b = obj(body)
    const p = obj(b?.payload)
    if (!b || !p) return null
    const kind = text(b.event)
    const ev = obj(p.scheduled_event) ?? {}
    const answers = arr(p.questions_and_answers).map((q) => ({ label: text(obj(q)?.question) ?? '', value: obj(q)?.answer }))
    if (kind === 'invitee.canceled') {
      // A reschedule cancels the old invitee and creates a new one that names it; the new one carries the move.
      const event: BookingEvent = p.rescheduled === true ? 'ignored' : 'cancelled'
      return finish('calendly', event, { email: p.email, name: p.name, website: websiteFromAnswers(answers), meetingUrl: obj(ev.location)?.join_url, startAt: text(ev.start_time), id: p.uri })
    }
    if (kind !== 'invitee.created') return finish('calendly', 'ignored', { email: null, website: null, meetingUrl: null, startAt: null, id: p.uri })
    const replaces = text(p.old_invitee)
    return finish(
      'calendly',
      replaces ? 'moved' : 'created',
      {
        email: p.email,
        name: p.name,
        firstName: p.first_name,
        lastName: p.last_name,
        website: websiteFromAnswers(answers),
        meetingUrl: obj(ev.location)?.join_url,
        startAt: text(ev.start_time),
        id: p.uri,
      },
      replaces,
    )
  },
}

const savvycal: Reader = {
  tool: 'savvycal',
  setup: 'In SavvyCal open Settings, Integrations, Webhooks and add this address. The webhook secret shown there goes below, so Prepwon can check each delivery.',
  signature: { header: 'x-savvycal-signature', kind: 'prefixed-hex', prefix: 'sha256=' },
  read(body) {
    const b = obj(body)
    if (!b) return null
    // The current payload is {type, data: {event}}; older webhooks send {type, payload}.
    const e = obj(obj(b.data)?.event) ?? obj(b.payload)
    if (!e) return null
    const type = text(b.type)
    const event: BookingEvent =
      type === 'event.created' || type === 'event.approved' ? 'created' : type === 'event.rescheduled' ? 'moved' : type === 'event.canceled' ? 'cancelled' : 'ignored'
    const attendees = arr(e.attendees).map(obj).filter((a): a is Obj => a !== null)
    const guest = attendees.find((a) => a.scheduler === true) ?? obj(e.scheduler) ?? {}
    const answers = arr(guest.fields).map((f) => ({ label: `${text(obj(f)?.id) ?? ''} ${text(obj(f)?.label) ?? ''}`, value: obj(f)?.value }))
    return finish('savvycal', event, {
      email: guest.email,
      name: guest.display_name,
      firstName: guest.first_name,
      lastName: guest.last_name,
      website: websiteFromAnswers(answers),
      meetingUrl: obj(e.conferencing)?.join_url ?? (text(e.location)?.startsWith('https://') ? e.location : null),
      startAt: text(e.start_at),
      id: e.id,
    })
  },
}

const tidycal: Reader = {
  tool: 'tidycal',
  setup: "In TidyCal open the API and webhooks settings and add a webhook with this address for booking created, rescheduled and cancelled. The secret TidyCal shows once (starting whsec_) goes below.",
  signature: { header: 'tidycal-signature', kind: 'timestamped', maxAgeSeconds: 300 },
  read(body) {
    const b = obj(body)
    const d = obj(b?.data)
    if (!b || !d) return null
    const type = text(b.type)
    const event: BookingEvent =
      type === 'booking.created' || type === 'booking.approved' ? 'created' : type === 'booking.rescheduled' ? 'moved' : type === 'booking.cancelled' ? 'cancelled' : 'ignored'
    const contact = obj(d.contact) ?? {}
    const answers = arr(d.questions).map((q) => ({ label: text(obj(q)?.question) ?? '', value: obj(q)?.answer }))
    return finish('tidycal', event, { email: contact.email, name: contact.name, website: websiteFromAnswers(answers), meetingUrl: d.meeting_url, startAt: text(d.starts_at), id: d.id })
  },
}

const fluentbooking: Reader = {
  tool: 'fluentbooking',
  setup: 'In FluentBooking open the calendar, then Webhooks (Pro), and add a feed for Booking Confirmed, Rescheduled and Canceled with this address. Set the request format to JSON and send all data.',
  signature: null,
  read(body) {
    const b = obj(obj(body)?.booking)
    if (!b) return null
    // The body names no event: the status says cancelled, and a reschedule is a new row naming its parent.
    const status = text(b.status)
    const moved = text(b.parent_id) !== null || text(b.reschedule_reason) !== null
    const event: BookingEvent =
      status === 'cancelled' || status === 'canceled' || status === 'rejected'
        ? 'cancelled'
        : status === 'scheduled' || status === 'pending'
          ? moved
            ? 'moved'
            : 'created'
          : 'ignored'
    const fields = obj(b.custom_fields) ?? {}
    const answers = Object.entries(fields).map(([label, value]) => ({ label, value }))
    // start_time is "YYYY-MM-DD HH:mm:ss", stored in UTC.
    const start = text(b.start_time)
    return finish(
      'fluentbooking',
      event,
      {
        email: b.email,
        firstName: b.first_name,
        lastName: b.last_name,
        website: websiteFromAnswers(answers),
        meetingUrl: obj(b.location_details)?.online_platform_link,
        startAt: start && /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}(:\d{2})?$/.test(start) ? `${start.replace(' ', 'T')}Z` : start,
        id: b.id,
      },
      event === 'moved' ? b.parent_id : null,
    )
  },
}

const gohighlevel: Reader = {
  tool: 'gohighlevel',
  setup: 'In GoHighLevel make a workflow with the Appointment Status trigger and a Webhook action that posts to this address. Answers from the booking form come with it.',
  signature: null,
  read(body) {
    const b = obj(body)
    const cal = obj(b?.calendar)
    if (!b || !cal) return null
    const status = (text(cal.appoinmentStatus) ?? text(cal.appointmentStatus) ?? text(cal.status) ?? '').toLowerCase()
    const event: BookingEvent = status === 'cancelled' || status === 'canceled' ? 'cancelled' : ['confirmed', 'booked', 'new', 'showed'].includes(status) ? 'created' : 'ignored'
    // Form answers sit at the top level under their question; contact fields are known keys.
    const answers = Object.entries(b)
      .filter(([, v]) => typeof v === 'string')
      .map(([label, value]) => ({ label, value }))
    const start = text(cal.startTime)
    const zone = text(cal.selectedTimezone) ?? text(b.timezone)
    const startAt = start && /(Z|[+-]\d{2}:?\d{2})$/i.test(start) ? start : start && zone ? zonedToUtc(start, zone) : null
    const address = text(cal.address)
    return finish('gohighlevel', event, {
      email: b.email,
      name: b.full_name,
      firstName: b.first_name,
      lastName: b.last_name,
      website: websiteFromAnswers(answers),
      meetingUrl: address?.startsWith('https://') ? address : null,
      startAt,
      id: cal.appointmentId ?? cal.id,
    })
  },
}

export const READERS: Record<ReadyTool, Reader> = { fluentbooking, calendly, gohighlevel, calcom, savvycal, tidycal }

export function readerFor(tool: string | null | undefined): Reader | null {
  return tool && tool in READERS ? READERS[tool as ReadyTool] : null
}

