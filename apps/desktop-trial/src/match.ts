/**
 * Which booked call has just started? Only pressing Join in Prepwon or the meeting's own
 * link settles it. The time, title and names can suggest a booking, never pick one,
 * because a wrong pick files one prospect's notes under another.
 */
import type { Sighting } from './sightings.ts'

export type Booking = {
  id: string
  /** Who booked. */
  name: string
  title: string
  startsAt: string
  endsAt: string
  url: string | null
}

/** Join pressed on a booking in Prepwon. */
export type JoinPress = { bookingId: string; at: number }

export type Answer =
  | { kind: 'match'; bookingId: string; by: 'join' | 'link' }
  | { kind: 'suggest'; bookingId: string; by: 'link' | 'time' | 'title' | 'name' }
  | { kind: 'ask' }

const MINUTE = 60_000
/** How long after pressing Join the meeting may open. */
const JOIN_WINDOW = 5 * MINUTE
/** A link used again on another day only settles the call near its booked time. */
const LINK_WINDOW = 60 * MINUTE
/** How early people join. */
const EARLY = 15 * MINUTE

type LinkKey = { form: string; id: string }

/** The part of a link that names the meeting, without passcodes and account numbers. Null when it is not a form we know. */
export function linkKey(url: string | null): LinkKey | null {
  let link: URL
  let path: string
  try {
    link = new URL(url ?? '')
    path = decodeURIComponent(link.pathname)
  } catch {
    return null
  }
  const host = link.hostname.toLowerCase()
  const under = (domain: string) => host === domain || host.endsWith(`.${domain}`)
  const key = (form: string, id: string | undefined): LinkKey | null => (id ? { form, id } : null)
  if (host === 'meet.google.com') return key('meet', path.toLowerCase().match(/^\/([a-z]{3}-[a-z]{4}-[a-z]{3})\/?$/)?.[1])
  if (under('zoom.us') || under('zoomgov.com')) return key('zoom', path.match(/^\/(?:j|w|s|wc|wc\/join)\/(\d{9,11})(?:\/|$)/)?.[1])
  if (['teams.microsoft.com', 'teams.live.com', 'teams.cloud.microsoft', 'gov.teams.microsoft.us'].includes(host)) {
    return key('teams-thread', path.match(/^\/l\/meetup-join\/(19:[^/]+)/)?.[1]) ?? key('teams-number', path.match(/^\/meet\/(\d+)\/?$/)?.[1])
  }
  return null
}

/** Whether two links open the same meeting; null when they can't be compared. */
function sameLink(a: string | null, b: string | null): boolean | null {
  const [x, y] = [linkKey(a), linkKey(b)]
  if (!x || !y) return null
  if (x.form === y.form) return x.id === y.id
  // Teams writes one meeting's link in two ways, so those can't rule each other out.
  return x.form.startsWith('teams') && y.form.startsWith('teams') ? null : false
}

const words = (text: string): string[] => text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []

/** "Dana" and "Dana Ortiz" are the same person; "Dana Ortiz" and "Dana Reed" are not. */
function sameName(a: string, b: string): boolean {
  const [x, y] = [words(a), words(b)]
  const [short, long] = x.length <= y.length ? [x, y] : [y, x]
  return short.length > 0 && short.every((word) => long.includes(word))
}

/**
 * Names the booking a detected meeting belongs to.
 * @param repName the rep's own name in the meeting, which says nothing about the prospect
 */
export function matchBooking(seen: Sighting, bookings: Booking[], { joins = [], repName = '' }: { joins?: JoinPress[]; repName?: string } = {}): Answer {
  const starts = (b: Booking) => Date.parse(b.startsAt)
  const ends = (b: Booking) => Date.parse(b.endsAt)
  // A link that opens another meeting rules the booking out, whatever else fits.
  const possible = bookings.filter((b) => sameLink(seen.url, b.url) !== false)

  const linked = possible.filter((b) => sameLink(seen.url, b.url))
  const near = linked.filter((b) => seen.detectedAt >= starts(b) - LINK_WINDOW && seen.detectedAt <= ends(b) + LINK_WINDOW)
  if (near.length === 1) return { kind: 'match', bookingId: near[0]!.id, by: 'link' }

  const pressed = joins.filter((j) => j.at <= seen.detectedAt && seen.detectedAt - j.at <= JOIN_WINDOW).sort((a, b) => b.at - a.at)[0]
  if (pressed && possible.some((b) => b.id === pressed.bookingId)) return { kind: 'match', bookingId: pressed.bookingId, by: 'join' }

  if (linked.length === 1) return { kind: 'suggest', bookingId: linked[0]!.id, by: 'link' }

  const now = (linked.length ? linked : possible).filter((b) => seen.detectedAt >= starts(b) - EARLY && seen.detectedAt <= ends(b))
  const others = seen.names.filter((name) => !repName || !sameName(name, repName))
  if (others.length) {
    // Someone who isn't on the booking makes the time alone worth nothing.
    const named = now.filter((b) => others.some((name) => sameName(name, b.name)))
    return named.length === 1 ? { kind: 'suggest', bookingId: named[0]!.id, by: 'name' } : { kind: 'ask' }
  }
  if (now.length === 1) return { kind: 'suggest', bookingId: now[0]!.id, by: 'time' }
  const titled = now.filter((b) => seen.title && words(seen.title).join(' ') === words(b.title).join(' '))
  return titled.length === 1 ? { kind: 'suggest', bookingId: titled[0]!.id, by: 'title' } : { kind: 'ask' }
}
