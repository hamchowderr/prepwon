/**
 * The short phone call a rep makes soon after a booking, before the meeting:
 * four things to ask, and what the rep noted. The questions are fixed text. The
 * notes are the rep's words, not the owner's, so they are never quoted and never
 * reach the prospect's screen. Prepwon sends the prospect nothing. Browser-safe.
 */
import { SAID_PERIODS, type SaidPeriod } from './call-funnel.ts'
import { withoutAnswered } from './last-call.ts'
import type { Report } from './report.ts'
import { WHO_ELSE } from './who-else.ts'

export const CONFIRM_CALL = {
  booked: { name: 'Why They Booked', ask: 'What made you book this call?' },
  enquiries: { name: 'How Many Enquiries They Get', ask: 'About how many enquiries do you get in a day, a week or a month?' },
  decider: { name: 'Who Decides', ask: WHO_ELSE.ask },
  invite: { name: 'The Invite Arrived', ask: 'Did the invite with the meeting link reach you?' },
} as const
export type ConfirmKey = keyof typeof CONFIRM_CALL
export const CONFIRM_KEYS = Object.keys(CONFIRM_CALL) as ConfirmKey[]
/** The ones answered in words. */
export const NOTED_KEYS = ['booked', 'decider'] as const satisfies ConfirmKey[]
type NotedKey = (typeof NOTED_KEYS)[number]

export const MAX_CONFIRM_NOTE = 300
const MOST_ENQUIRIES = 1_000_000

/** What the rep confirmed. A saved answer is always ticked. */
export type Confirmed = { ticked: ConfirmKey[]; notes: Partial<Record<NotedKey, string>>; enquiries: { count: number; per: SaidPeriod } | null }

export const NOTHING_CONFIRMED: Confirmed = { ticked: [], notes: {}, enquiries: null }

/** What the rep typed in the plan. */
export type ConfirmFields = { ticked: string[]; notes: Partial<Record<NotedKey, string>>; count: string; per: string }

export function parseConfirmed(f: ConfirmFields): { ok: true; confirmed: Confirmed } | { ok: false; error: string } {
  const notes: Confirmed['notes'] = {}
  for (const k of NOTED_KEYS) {
    const note = String(f.notes[k] ?? '').trim()
    if (note.length > MAX_CONFIRM_NOTE) return { ok: false, error: `Keep each answer under ${MAX_CONFIRM_NOTE} characters.` }
    if (note) notes[k] = note
  }
  const typed = f.count.replace(/[,\s]/g, '')
  const count = Number(typed)
  const per = SAID_PERIODS.find((p) => p === f.per)
  if (typed && (!/^\d+$/.test(typed) || count < 1 || count > MOST_ENQUIRIES || !per)) return { ok: false, error: 'Give the enquiries as a whole number, like 40.' }
  const enquiries = typed ? { count, per: per! } : null
  // The number is what the call needs, so a tick alone says nothing.
  if (!enquiries && f.ticked.includes('enquiries')) return { ok: false, error: 'Add how many enquiries they get, or untick it.' }
  const answered = (k: ConfirmKey) => (k === 'enquiries' ? !!enquiries : k !== 'invite' && !!notes[k])
  return { ok: true, confirmed: { ticked: CONFIRM_KEYS.filter((k) => answered(k) || f.ticked.includes(k)), notes, enquiries } }
}

/** One thing settled before the call, as the live panel shows it. `answer` is null when it was only ticked. */
export type ConfirmedLine = { key: ConfirmKey; name: string; answer: string | null }

export function confirmedLines(c: Confirmed): ConfirmedLine[] {
  const answer = (k: ConfirmKey) => (k === 'enquiries' ? c.enquiries && `About ${c.enquiries.count.toLocaleString('en-US')} a ${c.enquiries.per}` : k === 'invite' ? null : (c.notes[k] ?? null))
  return c.ticked.map((key) => ({ key, name: CONFIRM_CALL[key].name, answer: answer(key) }))
}

/** The report without what the phone call already settled. */
export function withoutConfirmed(report: Report, c: Confirmed): Report {
  return withoutAnswered(report, {
    numbers: c.enquiries ? [{ key: 'leads', value: c.enquiries.count, quote: '', on: '' }] : [],
    answered: c.ticked.includes('decider') ? [{ question: WHO_ELSE.ask, answer: c.notes.decider ?? '' }] : [],
    settled: [],
  })
}
