/**
 * Reading a booking tool's webhook delivery. Each company maps the fields of
 * its tool's delivery onto Prepwon's booking once (Send A Test); later
 * deliveries are read with that mapping. Browser-safe: no Node imports.
 */

/** What Prepwon needs from a booking, in the order the mapping screen shows them. */
export const BOOKING_FIELDS = ['prospectEmail', 'prospectName', 'firstName', 'lastName', 'website', 'meetingUrl', 'startAt', 'bookingId'] as const
export type BookingField = (typeof BOOKING_FIELDS)[number]

export const BOOKING_FIELD_LABELS: Record<BookingField, string> = {
  prospectEmail: 'Email',
  prospectName: 'Full Name',
  firstName: 'First Name',
  lastName: 'Last Name',
  website: 'Website',
  meetingUrl: 'Meeting Link',
  startAt: 'Start Time',
  bookingId: 'Booking Id',
}

/** The booking tools a company can pick for its webhook; `other` is any tool not listed. */
export const BOOKING_TOOLS = [
  { id: 'fluentbooking', name: 'FluentBooking' },
  { id: 'calendly', name: 'Calendly' },
  { id: 'gohighlevel', name: 'GoHighLevel' },
  { id: 'calcom', name: 'Cal.com' },
  { id: 'acuity', name: 'Acuity Scheduling' },
  { id: 'hubspot', name: 'HubSpot Meetings' },
  { id: 'zoho', name: 'Zoho Bookings' },
  { id: 'savvycal', name: 'SavvyCal' },
  { id: 'tidycal', name: 'TidyCal' },
  { id: 'other', name: 'Another Tool' },
] as const
export type BookingToolId = (typeof BOOKING_TOOLS)[number]['id']

export function bookingToolName(id: string | null | undefined): string | null {
  return BOOKING_TOOLS.find((t) => t.id === id)?.name ?? null
}

/** Which path in the delivery fills each field, e.g. `{ prospectEmail: 'guest.email' }`. */
export type BookingMapping = Partial<Record<BookingField, string>>

/** One value in a delivery, by its dotted path (`booking.custom_form_data.website`). */
export type DeliveryField = { path: string; value: string }

/** The booking a delivery describes, ready to save. */
export type IntakeBooking = {
  prospectEmail: string
  prospectName: string
  website: string
  meetingUrl: string
  startAt: string
  bookingId?: string
}

export type IntakeResult = { ok: true; booking: IntakeBooking } | { ok: false; missing: BookingField[] }

const MAX_FIELDS = 300
const MAX_DEPTH = 6

/** Every text, number or true/false value in the delivery, by path. */
export function flattenDelivery(body: unknown): DeliveryField[] {
  const out: DeliveryField[] = []
  const walk = (value: unknown, path: string, depth: number) => {
    if (out.length >= MAX_FIELDS || value === null || value === undefined) return
    if (typeof value === 'string') {
      if (value.trim()) out.push({ path, value: value.trim() })
      return
    }
    if (typeof value === 'number' || typeof value === 'boolean') {
      out.push({ path, value: String(value) })
      return
    }
    if (depth >= MAX_DEPTH || typeof value !== 'object') return
    const entries = Array.isArray(value) ? value.map((v, i) => [String(i), v] as const) : Object.entries(value)
    for (const [key, child] of entries) walk(child, path ? `${path}.${key}` : key, depth + 1)
  }
  walk(body, '', 0)
  return out
}

/** The value at a dotted path, as trimmed text, or null. */
export function valueAt(body: unknown, path: string): string | null {
  let at: unknown = body
  for (const key of path.split('.')) {
    if (at === null || typeof at !== 'object') return null
    at = (at as Record<string, unknown>)[key]
  }
  if (typeof at === 'string') return at.trim() || null
  if (typeof at === 'number' || typeof at === 'boolean') return String(at)
  return null
}

const last = (path: string) => (path.split('.').at(-1) ?? '').toLowerCase().replace(/[^a-z0-9]/g, '')

/** A date and time that says its time zone (`Z` or `+02:00`); one without could be any zone. */
const hasZone = (v: string) => /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})$/i.test(v) && !Number.isNaN(Date.parse(v))

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const URLISH = /^(https?:\/\/)?[a-z0-9-]+(\.[a-z0-9-]+)+(\/\S*)?$/i
const MEETING = /^https:\/\/([a-z0-9-]+\.)*(zoom\.us|meet\.google\.com|teams\.microsoft\.com|teams\.live\.com|webex\.com|whereby\.com|meet\.jit\.si|around\.co)\//i

/** Key names each field usually has, best first. */
const NAMES: Record<BookingField, string[]> = {
  prospectEmail: ['prospectemail', 'email', 'emailaddress', 'inviteeemail', 'guestemail', 'attendeeemail', 'contactemail'],
  prospectName: ['prospectname', 'name', 'fullname', 'inviteename', 'guestname', 'attendeename', 'contactname'],
  firstName: ['firstname', 'fname', 'givenname'],
  lastName: ['lastname', 'lname', 'surname', 'familyname'],
  website: ['website', 'prospectwebsite', 'websiteurl', 'companywebsite', 'site', 'url', 'businesswebsite', 'domain'],
  meetingUrl: ['meetingurl', 'meetinglink', 'joinurl', 'locationurl', 'videourl', 'hangoutlink', 'location', 'onlinemeetingurl'],
  startAt: ['startat', 'starttime', 'start', 'startdatetime', 'starttimeutc', 'scheduledat', 'datetime'],
  bookingId: ['bookingid', 'uid', 'uuid', 'appointmentid', 'eventid', 'id'],
}

const FITS: Record<BookingField, (v: string) => boolean> = {
  prospectEmail: (v) => EMAIL.test(v),
  prospectName: (v) => v.length <= 200 && !EMAIL.test(v) && !/^https?:/i.test(v),
  firstName: (v) => v.length <= 100 && !EMAIL.test(v),
  lastName: (v) => v.length <= 100 && !EMAIL.test(v),
  website: (v) => URLISH.test(v) && !MEETING.test(v) && !EMAIL.test(v),
  meetingUrl: (v) => MEETING.test(v),
  startAt: (v) => hasZone(v),
  bookingId: (v) => v.length <= 200,
}

/**
 * A first guess at the mapping from key names and values: the email field is
 * the first value that is an email under an email-like key, and so on. A
 * meeting link is also found by its address when no key names it.
 */
export function guessMapping(fields: DeliveryField[]): BookingMapping {
  const mapping: BookingMapping = {}
  const used = new Set<string>()
  for (const field of BOOKING_FIELDS) {
    for (const name of NAMES[field]) {
      const hit = fields.find((f) => !used.has(f.path) && last(f.path) === name && FITS[field](f.value))
      if (hit) {
        mapping[field] = hit.path
        used.add(hit.path)
        break
      }
    }
  }
  if (!mapping.meetingUrl) {
    const link = fields.find((f) => !used.has(f.path) && MEETING.test(f.value))
    if (link) mapping.meetingUrl = link.path
  }
  return mapping
}

/** Email domains people use for themselves, not their business. */
const PERSONAL = new Set([
  'gmail.com', 'googlemail.com', 'yahoo.com', 'ymail.com', 'hotmail.com', 'outlook.com', 'live.com', 'msn.com', 'icloud.com', 'me.com', 'mac.com',
  'aol.com', 'proton.me', 'protonmail.com', 'gmx.com', 'mail.com', 'zoho.com', 'yandex.com', 'comcast.net', 'att.net', 'verizon.net', 'sbcglobal.net',
])

export const isPersonalEmail = (email: string) => PERSONAL.has((email.split('@')[1] ?? '').toLowerCase())

/** `acme.com`, `www.acme.com/` or `http://acme.com` as `https://acme.com`. */
export function normalizeSite(value: string): string | null {
  const v = value.trim().replace(/\/+$/, '')
  if (!URLISH.test(v)) return null
  return /^https?:\/\//i.test(v) ? v.replace(/^http:/i, 'https:') : `https://${v}`
}

/**
 * Reads a delivery with a mapping. The website falls back to the domain of a
 * work email; a missing meeting link is left empty (a phone or in-person call).
 * Says which fields are missing when it cannot make a booking.
 */
export function readDelivery(body: unknown, mapping: BookingMapping): IntakeResult {
  const get = (f: BookingField) => {
    const path = mapping[f]
    return path ? valueAt(body, path) : null
  }
  const missing: BookingField[] = []
  const email = get('prospectEmail')?.toLowerCase() ?? null
  if (!email || !EMAIL.test(email)) missing.push('prospectEmail')
  const name = get('prospectName') ?? ([get('firstName'), get('lastName')].filter(Boolean).join(' ') || null)
  if (!name) missing.push('prospectName')
  const website = get('website')
  let site = website ? normalizeSite(website) : null
  if (!site && email && EMAIL.test(email) && !isPersonalEmail(email)) site = `https://${email.split('@')[1]}`
  if (!site) missing.push('website')
  const meeting = get('meetingUrl')
  // Phone and in-person calls have no link: the booking is kept, and gets a report but no bot.
  const meetingUrl = meeting && /^https:\/\//i.test(meeting) ? meeting : ''
  const start = get('startAt')
  const startAt = start && hasZone(start) ? new Date(start.replace(' ', 'T')).toISOString() : null
  if (!startAt) missing.push('startAt')
  if (missing.length) return { ok: false, missing }
  const bookingId = get('bookingId') ?? undefined
  return {
    ok: true,
    booking: { prospectEmail: email!, prospectName: name!.slice(0, 200), website: site!, meetingUrl, startAt: startAt!, ...(bookingId && { bookingId: bookingId.slice(0, 200) }) },
  }
}
