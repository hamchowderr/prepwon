/**
 * What a rep says first on a second call: the problem in the owner's words, the
 * numbers they gave and what was agreed, then whether anything has changed.
 * The wording is fixed text around what the last call heard. Browser-safe.
 */
import type { SaidPeriod } from './call-funnel.ts'
import type { CallState } from './call.ts'
import { fmt } from './format.ts'
import { NUMBER_KEYS, type NumberKey } from './levers.ts'
import { stillOpening } from './opening.ts'

/** What the owner said on the last call itself. Nothing carried in from an earlier call or noted by phone. */
export type HeardLast = { problem: string | null; numbers: { key: NumberKey; value: number; per: SaidPeriod | null }[]; agreed: string[] }

export type RecapLine = { name: string; line: string }

/** More than this is a list to read out, not a recap. */
const MOST_AGREED = 3

const SPOKEN: Record<NumberKey, (n: string) => string> = {
  leads: (n) => `${n} enquiries a year`,
  conv: (n) => `${n} of enquiries become customers`,
  tx: (n) => `customers buy ${n} times a year`,
  sale: (n) => `an average sale of ${n}`,
  margin: (n) => `you keep ${n} of each sale before overhead`,
  existing: (n) => `${n} customers today`,
  stay: (n) => `${n} of customers stay each year`,
}

/** What the last call heard, from its live state and its notes. `example` is the owner's own words in the notes. */
export function heardLast(call: Partial<CallState> | null, notes: { example?: string | null } | null, agreed: string[]): HeardLast {
  const enquiries = call?.funnel?.enquiries
  return {
    problem: call?.problem?.quote ?? call?.example?.quote ?? notes?.example ?? null,
    numbers: NUMBER_KEYS.flatMap((key) => {
      const n = call?.said?.[key]
      // At 0 it was there before anyone spoke: from an earlier call, or from the rep's notes.
      if (!n || n.at <= 0) return []
      // Their count as they gave it, not the yearly one worked out from it.
      return [key === 'leads' && enquiries?.at === n.at ? { key, value: enquiries.value, per: enquiries.per } : { key, value: n.value, per: null }]
    }),
    agreed: agreed.slice(0, MOST_AGREED),
  }
}

const trimmed = (t: string) => t.trim().replace(/[.\s]+$/, '')

/** The recap to say, or none when the last call left nothing to go over. */
export function recapLines(heard: HeardLast | null | undefined): RecapLine[] {
  if (!heard) return []
  const lines: RecapLine[] = []
  if (heard.problem) lines.push({ name: 'The Problem In Their Words', line: `Last time I heard this: ‘${trimmed(heard.problem)}.’` })
  if (heard.numbers.length) {
    const said = heard.numbers.map(({ key, value, per }) => (per ? `${value.toLocaleString('en-US')} enquiries a ${per}` : SPOKEN[key](fmt(key, value))))
    lines.push({ name: 'The Numbers They Gave', line: `These are the numbers I wrote down: ${said.join(', ')}.` })
  }
  if (heard.agreed.length) lines.push({ name: 'What Was Agreed', line: `And this is what we agreed: ${heard.agreed.map(trimmed).join('; ')}.` })
  return lines.length ? [...lines, { name: 'Ask What Changed', line: 'Is that still right, or has anything changed since then?' }] : []
}

/** The recap while the call is still opening. */
export function recapNow(s: CallState): RecapLine[] | null {
  return s.recap?.length && stillOpening(s) ? s.recap : null
}
