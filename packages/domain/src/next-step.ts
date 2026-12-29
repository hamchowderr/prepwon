/**
 * The day both sides agree to talk again. When the booked time is nearly over
 * and there is none, the rep's screen asks for one; when a call ends without
 * one, a short email proposes two times. Fixed text throughout. Browser-safe.
 */
import type { Line } from './call.ts'
import { wasSaid } from './capacity.ts'
import type { CallReview } from './practice.ts'

export const SET_A_DAY = {
  name: 'No Next Step Yet',
  ask: 'Before we finish, which day can we pick this up again?',
  why: 'The booked time is nearly over and no day is set.',
}

/** Minutes before the booked end when a missing next step is worth interrupting for. */
export const NEARLY_OVER_MINUTES = 5

/** What the rep's screen shows when half the booked time went on questions and no fix is picked. */
export const HALF_TIME = 'Half The Time Is Gone'
/** Minutes it stays up after half time. It shows once: past them it never comes back. */
export const HALF_TIME_MINUTES = 5

/**
 * The one question still worth asking when more than half the booked time has
 * gone and no fix is picked. `left` and `booked` are minutes; without both
 * there is nothing to go by. The caller passes `picked` once the call is past
 * picking the fix or one is agreed.
 */
export function halfTime({ gap, picked, left, booked }: { gap: boolean; picked: boolean; left: number | null; booked: number | null }): { name: string; ask: string; why: string } | null {
  if (picked || left === null || booked === null) return null
  const past = booked / 2 - left
  if (past <= 0 || past > HALF_TIME_MINUTES) return null
  return gap
    ? { name: HALF_TIME, ask: 'Would fixing that first be the right place to start?', why: 'More than half the booked time has gone and no fix is picked yet. The price still needs time.' }
    : { name: HALF_TIME, ask: 'Of everything you have told me, what costs you the most when it goes wrong?', why: 'More than half the booked time has gone and no gap is found yet. The price still needs time.' }
}

/** What was agreed to do next, in the words said on the call. */
export type NextStep = { quote: string; at: number }

/** The next step after new lines. Either side may name the day, so the words count from both. */
export function heardNextStep(have: NextStep | null, quote: string | null | undefined, lines: Line[], at: number): NextStep | null {
  return quote && wasSaid(quote, lines.map((l) => l.text)) ? { quote, at } : have
}

/** Minutes left of the booked time, below zero once it has passed. Null when the end is not known. */
export function minutesLeft(endsAt: string | null | undefined, now: Date): number | null {
  const end = Date.parse(endsAt ?? '')
  return Number.isNaN(end) ? null : (end - now.getTime()) / 60_000
}

/** How long the meeting was booked for, in minutes. Null when either time is not known. */
export function minutesBooked(startsAt: string | null | undefined, endsAt: string | null | undefined): number | null {
  const left = minutesLeft(endsAt, new Date(startsAt ?? ''))
  return left !== null && left > 0 ? left : null
}

export type CallEnding = {
  /** What the live screen heard. */
  live: NextStep | null
  /** The checked review; null when the call has none. */
  review: Pick<CallReview, 'nextStep'> | null
  /** The notes' next steps, which count only without a review. */
  steps: { when: string | null }[]
  /** What the rep recorded: a day, or a deal already won or lost, needs no reminder. */
  deal: { stage: string; nextAt: string | null } | null
}

/** Whether a finished call has nothing definite after it. */
export function endedWithoutStep({ live, review, steps, deal }: CallEnding): boolean {
  if (live || (deal && (deal.stage !== 'open' || deal.nextAt))) return false
  return review ? !review.nextStep : !steps.some((s) => s.when)
}

/** Two times to offer: the next two weekdays, morning then afternoon, on the clock of `from`. */
export function twoTimes(from: Date): [Date, Date] {
  const day = new Date(from)
  const next = (hour: number) => {
    do day.setDate(day.getDate() + 1)
    while (day.getDay() === 0 || day.getDay() === 6)
    day.setHours(hour, 0, 0, 0)
    return new Date(day)
  }
  return [next(10), next(14)]
}

/** The email that proposes them. The rep sends it from their own mail. */
export function twoTimesEmail(prospect: string, times: string[]): { subject: string; body: string } {
  const first = prospect.trim().split(/\s+/)[0]
  return {
    subject: 'Two times to talk again',
    body: `Hi${first ? ` ${first}` : ''},\n\nThank you for your time on our call. We did not set a time to talk again, so here are two:\n\n${times.map((t) => `- ${t}`).join('\n')}\n\nDoes either one work for you? If not, send me a time that does.`,
  }
}
