/**
 * Readers for booking tools that Prepwon reads through the company's
 * connected account instead of a webhook (Zoho Bookings, HubSpot Meetings, Acuity Scheduling). Each turns one appointment, as the
 * tool's list returns it, into the same delivery the webhook readers make, so
 * the booking intake treats both alike. Browser-safe: no Node imports.
 */
import { type BookingEvent, finish, type ToolDelivery, websiteFromAnswers, zonedToUtc } from './booking-readers.ts'

/** Tools read on a timer through a connected account. */
export type PolledTool = 'zoho' | 'hubspot' | 'acuity'

type Obj = Record<string, unknown>
const obj = (v: unknown): Obj | null => (v !== null && typeof v === 'object' && !Array.isArray(v) ? (v as Obj) : null)
const text = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : typeof v === 'number' ? String(v) : null)

/** A Zoom, Meet, Teams or Webex meeting link. */
const MEETING_LINK = /^https:\/\/\S*(zoom\.us|meet\.google\.com|teams\.(microsoft|live)\.com|webex\.com)\//i

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']

/** Zoho's `20-Dec-2026 10:00:00` as a local wall time (`2026-12-20T10:00:00`); null when it is not that. */
export function zohoWallTime(value: string): string | null {
  const m = /^(\d{1,2})-([A-Za-z]{3})-(\d{4}) (\d{2}):(\d{2})(?::(\d{2}))?$/.exec(value.trim())
  const month = m ? MONTHS.indexOf(m[2]!.toLowerCase()) : -1
  if (!m || month < 0) return null
  const pad = (n: number | string) => String(n).padStart(2, '0')
  return `${m[3]}-${pad(month + 1)}-${pad(m[1]!)}T${m[4]}:${m[5]}:${m[6] ?? '00'}`
}

/** Zoho's statuses: booked ones are kept, cancelled ones cancel, finished ones are left alone. */
const ZOHO_EVENT: Record<string, BookingEvent> = {
  upcoming: 'created',
  pending: 'created',
  ongoing: 'created',
  pending_payment: 'created',
  cancel: 'cancelled',
  cancelled: 'cancelled',
}

/** The custom form answers Zoho returns with `need_customer_more_info`, as label and value pairs. */
function zohoAnswers(more: unknown): { label: string; value: unknown }[] {
  if (Array.isArray(more)) {
    return more.map((a) => obj(a)).filter((a): a is Obj => !!a).map((a) => ({ label: text(a.label) ?? text(a.name) ?? text(a.key) ?? '', value: a.value }))
  }
  return Object.entries(obj(more) ?? {}).map(([label, value]) => ({ label, value }))
}

/**
 * One Zoho Bookings appointment. A move keeps Zoho's booking id, so the intake
 * sees a known id with a new start and moves the stored booking.
 */
export function readZohoAppointment(appointment: unknown): ToolDelivery | null {
  const a = obj(appointment)
  if (!a || !text(a.booking_id)) return null
  const status = (text(a.status) ?? '').toLowerCase().replace(/\s+/g, '_')
  const event = ZOHO_EVENT[status] ?? 'ignored'
  const answers = zohoAnswers(a.customer_more_info)
  const iso = text(a.iso_start_time)
  const wall = text(a.start_time) ? zohoWallTime(text(a.start_time)!) : null
  const zone = text(a.time_zone)
  const startAt = iso && /(Z|[+-]\d{2}:?\d{2})$/i.test(iso) ? iso : wall && zone ? zonedToUtc(wall, zone) : null
  const isMeeting = (v: unknown) => !!text(v) && MEETING_LINK.test(text(v)!)
  const link = answers.map((x) => text(x.value)).find(isMeeting)
  return finish('zoho', event, {
    email: a.customer_email,
    name: a.customer_name,
    // A video link answer is the meeting, never the prospect's website.
    website: websiteFromAnswers(answers.filter((x) => !isMeeting(x.value))),
    meetingUrl: link ?? null,
    startAt,
    id: a.booking_id,
  })
}

/** HubSpot's meeting outcomes: scheduled and rescheduled ones are kept, cancelled ones cancel, held ones are left alone. */
const HUBSPOT_EVENT: Record<string, BookingEvent> = { scheduled: 'created', rescheduled: 'created', canceled: 'cancelled', cancelled: 'cancelled' }

/** HubSpot's times come as ISO strings or as epoch milliseconds. */
function hubspotTime(v: unknown): string | null {
  const t = text(v)
  if (!t) return null
  const at = /^\d{11,}$/.test(t) ? new Date(Number(t)) : new Date(t)
  return Number.isNaN(at.getTime()) ? null : at.toISOString()
}

/**
 * One HubSpot meeting booked through a HubSpot Meetings link, with the contact
 * it is associated with (`{ meeting: { id, properties }, contact: { properties } }`).
 * A move keeps the meeting id and changes its start, so the intake moves the booking.
 */
export function readHubspotMeeting(row: unknown): ToolDelivery | null {
  const r = obj(row)
  const meeting = obj(r?.meeting)
  const props = obj(meeting?.properties) ?? {}
  if (!meeting || !text(meeting.id)) return null
  const contact = obj(obj(r?.contact)?.properties) ?? {}
  const outcome = (text(props.hs_meeting_outcome) ?? 'scheduled').toLowerCase()
  const event = meeting.archived === true ? 'cancelled' : HUBSPOT_EVENT[outcome] ?? 'ignored'
  const link = [props.hs_meeting_external_url, props.hs_meeting_location].map(text).find((v) => !!v && MEETING_LINK.test(v))
  const site = text(contact.website)
  return finish('hubspot', event, {
    email: contact.email,
    firstName: contact.firstname,
    lastName: contact.lastname,
    website: site ? websiteFromAnswers([{ label: 'website', value: site }]) : null,
    meetingUrl: link ?? null,
    startAt: hubspotTime(props.hs_meeting_start_time ?? props.hs_timestamp),
    id: meeting.id,
  })
}

/**
 * One Acuity appointment, as `{ appointment, canceled }`: Acuity lists booked
 * and cancelled appointments in separate calls, so the lister says which list
 * the row came from. A reschedule keeps the id and changes `datetime`.
 */
export function readAcuityAppointment(row: unknown): ToolDelivery | null {
  const r = obj(row)
  const a = obj(r?.appointment)
  if (!a || !text(a.id)) return null
  const answers = (Array.isArray(a.forms) ? a.forms : [])
    .flatMap((f) => (Array.isArray(obj(f)?.values) ? (obj(f)!.values as unknown[]) : []))
    .map((v) => obj(v))
    .filter((v): v is Obj => !!v)
    .map((v) => ({ label: text(v.name) ?? '', value: v.value }))
  const isMeeting = (v: unknown) => !!text(v) && MEETING_LINK.test(text(v)!)
  const link = [a.location, ...answers.map((x) => x.value)].map(text).find(isMeeting)
  const at = text(a.datetime)
  const startAt = at && !Number.isNaN(Date.parse(at)) ? new Date(at).toISOString() : null
  return finish('acuity', r?.canceled === true ? 'cancelled' : 'created', {
    email: a.email,
    firstName: a.first_name,
    lastName: a.last_name,
    website: websiteFromAnswers(answers.filter((x) => !isMeeting(x.value))),
    meetingUrl: link ?? null,
    startAt,
    id: a.id,
  })
}

export const APPOINTMENT_READERS: Record<PolledTool, (appointment: unknown) => ToolDelivery | null> = {
  zoho: readZohoAppointment,
  hubspot: readHubspotMeeting,
  acuity: readAcuityAppointment,
}
