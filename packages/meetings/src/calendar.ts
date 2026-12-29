import type { RecallCalendarEvent } from './client'
import { isMeetingLink } from './platform'

/**
 * Calendar V2 scheduling rules: which synced events get a bot. Recall syncs the events;
 * the app decides (https://docs.recall.ai/docs/scheduling-guide). Pure functions, so the
 * opt-in rule is tested without Recall.
 */

/**
 * The opt-in rule:
 * - external: events with a meeting link and at least one guest outside the internal
 *   domains that the calendar owner has not declined
 * - tagged: events whose title contains the tag (such as "[notetaker]")
 * - off: no automatic bots; calendars only sync
 */
export type RecordRule = { kind: 'external' | 'tagged' | 'off'; tag: string; internalDomains: string[] }

export type Decision = { record: true } | { record: false; reason: SkipReason }
export type SkipReason = 'skipped' | 'not_sales' | 'deleted' | 'cancelled' | 'past' | 'no_link' | 'declined' | 'guest_declined' | 'internal_only' | 'not_tagged' | 'rule_off' | 'on_computer' | 'not_recorded'

export type Guest = { email: string; name: string | null; /** Set when this guest said no. */ declined?: true }

/** The parts of a Google Calendar or Microsoft Graph event that the rule reads. */
export type EventFacts = {
  title: string
  cancelled: boolean
  /** The calendar owner's answer: accepted, declined, tentative, needsAction, or null when unknown. */
  ownerResponse: string | null
  guests: Guest[]
  /** The recurring series this event belongs to (Google recurringEventId, Graph seriesMasterId), or null. */
  seriesId: string | null
  /** What the invite says: its description, then its place. Booking tools put the form's answers here. */
  details: string
  /** The description alone, as the provider sends it. */
  description: string
  /** A date with no time, such as a holiday or a trip. */
  allDay: boolean
}

type GoogleRaw = {
  summary?: string
  recurringEventId?: string
  description?: string
  location?: string
  start?: { date?: string }
  status?: string
  attendees?: { email?: string; displayName?: string; self?: boolean; responseStatus?: string; resource?: boolean }[]
}
type GraphRaw = {
  subject?: string
  seriesMasterId?: string
  body?: { content?: string }
  bodyPreview?: string
  location?: { displayName?: string }
  isAllDay?: boolean
  isCancelled?: boolean
  responseStatus?: { response?: string }
  attendees?: { emailAddress?: { address?: string; name?: string }; type?: string; status?: { response?: string } }[]
}

const joined = (...parts: (string | undefined)[]) => parts.filter(Boolean).join('\n')

/** Reads the provider's raw event, Google or Outlook, into the few facts the rule needs. */
export function eventFacts(event: Pick<RecallCalendarEvent, 'raw'>, ownerEmail: string | null): EventFacts {
  const owner = ownerEmail?.toLowerCase() ?? null
  const graph = (event.raw ?? {}) as GraphRaw
  if (graph.subject !== undefined || graph.isCancelled !== undefined || graph.responseStatus !== undefined) {
    const raw = graph
    const graphResponse = raw.responseStatus?.response ?? null
    return {
      title: raw.subject ?? '',
      cancelled: !!raw.isCancelled,
      ownerResponse: graphResponse === 'none' ? null : graphResponse === 'tentativelyAccepted' ? 'tentative' : graphResponse,
      guests: (raw.attendees ?? [])
        .filter((a) => a.type !== 'resource')
        .map((a) => ({ email: (a.emailAddress?.address ?? '').toLowerCase(), name: a.emailAddress?.name?.trim() || null, ...(a.status?.response === 'declined' && { declined: true as const }) }))
        .filter((g) => g.email && g.email !== owner),
      seriesId: raw.seriesMasterId ?? null,
      details: joined(raw.body?.content ?? raw.bodyPreview, raw.location?.displayName),
      description: raw.body?.content ?? raw.bodyPreview ?? '',
      allDay: !!raw.isAllDay,
    }
  }
  const raw = (event.raw ?? {}) as GoogleRaw
  const attendees = raw.attendees ?? []
  const self = attendees.find((a) => a.self || (owner && a.email?.toLowerCase() === owner))
  return {
    title: raw.summary ?? '',
    cancelled: raw.status === 'cancelled',
    ownerResponse: self?.responseStatus ?? null,
    guests: attendees
      .filter((a) => !a.resource && !a.self && a.email && a.email.toLowerCase() !== owner)
      .map((a) => ({ email: a.email!.toLowerCase(), name: a.displayName?.trim() || null, ...(a.responseStatus === 'declined' && { declined: true as const }) })),
    seriesId: raw.recurringEventId ?? null,
    details: joined(raw.description, raw.location),
    description: raw.description ?? '',
    allDay: !!raw.start?.date,
  }
}

export function externalGuests(facts: EventFacts, internalDomains: string[]): Guest[] {
  const internal = new Set(internalDomains.map((d) => d.toLowerCase()))
  return facts.guests.filter((g) => !internal.has(g.email.split('@')[1] ?? ''))
}

/**
 * Whether this event should have a bot under the rule. `no_link` comes last: such
 * a meeting is on and has an outside guest, so only the bot is missing.
 */
export function decide(event: RecallCalendarEvent, ownerEmail: string | null, rule: RecordRule, now = Date.now()): Decision {
  if (rule.kind === 'off') return { record: false, reason: 'rule_off' }
  if (event.is_deleted) return { record: false, reason: 'deleted' }
  if (Date.parse(event.end_time) <= now) return { record: false, reason: 'past' }
  const facts = eventFacts(event, ownerEmail)
  if (facts.cancelled) return { record: false, reason: 'cancelled' }
  if (facts.ownerResponse === 'declined') return { record: false, reason: 'declined' }
  const outside = externalGuests(facts, rule.internalDomains)
  if (rule.kind === 'tagged' && !facts.title.toLowerCase().includes(rule.tag.toLowerCase())) return { record: false, reason: 'not_tagged' }
  if (rule.kind === 'external' && outside.length === 0) return { record: false, reason: 'internal_only' }
  // Everyone from outside said no: some booking tools cancel this way and leave the event up.
  if (outside.length > 0 && outside.every((g) => g.declined)) return { record: false, reason: 'guest_declined' }
  return event.meeting_url && isMeetingLink(event.meeting_url) ? { record: true } : { record: false, reason: 'no_link' }
}

/**
 * Recall's recommended "deduplicate all" key: one bot per meeting across every connected
 * calendar in the workspace. It must stay the same scheme for every event.
 */
export function deduplicationKey(event: Pick<RecallCalendarEvent, 'start_time' | 'meeting_url'>): string {
  return `${event.start_time}-${event.meeting_url}`
}

/** Same meeting, whichever path scheduled it: link without query noise or trailing slash, start to the minute. */
export function sameMeeting(a: { url: string; at: number }, b: { url: string; at: number }): boolean {
  return normalizeLink(a.url) === normalizeLink(b.url) && Math.abs(a.at - b.at) < 60_000
}

function normalizeLink(url: string): string {
  try {
    const u = new URL(url)
    // Teams puts the meeting id in the path and context in the query; Zoom and Meet carry no identity in the query.
    return `${u.hostname.toLowerCase()}${decodeURIComponent(u.pathname).replace(/\/+$/, '')}`
  } catch {
    return url.trim()
  }
}

/** More outside guests than this and a meeting is a group event, not a sales call. */
export const SALES_CALL_MAX_GUESTS = 3

/**
 * Whether a meeting that gets a bot also looks like a sales call worth a report:
 * one to three outside guests, all from one company, at a set time, and not part of
 * a recurring series. Community calls, panels and weekly check-ins have many guests from
 * several companies, or repeat. Each personal-email guest (`personal`) counts
 * as a company of their own. A rep's own mark wins over this.
 */
export function looksLikeSalesCall(
  facts: Pick<EventFacts, 'seriesId' | 'allDay'>,
  outsideGuests: Guest[],
  personal: (email: string) => boolean = () => false,
): boolean {
  if (facts.seriesId || facts.allDay) return false
  if (outsideGuests.length === 0 || outsideGuests.length > SALES_CALL_MAX_GUESTS) return false
  const companies = new Set(outsideGuests.map((g) => (personal(g.email) ? g.email.toLowerCase() : (g.email.split('@')[1] ?? '').toLowerCase())))
  return companies.size === 1
}
