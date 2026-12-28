import { fmt } from './format.ts'
import { NUMBER_NAMES } from './last-call.ts'
import { NUMBER_KEYS, type NumberKey } from './levers.ts'

/** One of a won client's numbers, before the work and after it, each with its day (YYYY-MM-DD). `after` stays null until the rep asks. */
export type ResultNumber = { key: NumberKey; before: number; beforeAt: string; after: number | null; afterAt: string | null }

/** What changed for a won client. Nothing is shown to anyone else until `agreedOn`, the day the client said yes. */
export type DealResults = { numbers: ResultNumber[]; business: string; did: string; agreedOn: string | null }

/** How each number reads in a sentence another business owner sees. */
const PHRASES: Record<NumberKey, string> = {
  leads: 'Leads a year',
  conv: 'Leads who become customers',
  tx: 'Purchases per customer a year',
  sale: 'The average sale',
  margin: 'What is kept from each sale',
  existing: 'Customers',
  stay: 'Customers who stay a year',
}

const DAY_MS = 86_400_000
const SHARES: readonly NumberKey[] = ['conv', 'margin', 'stay']

/** Whether a number is typed and shown as a percent. */
export const isShare = (key: NumberKey) => SHARES.includes(key)

/** A saved number as the rep types it: 0.3 is 30 for a percent. */
export const typedNumber = (key: NumberKey, value: number | null) => (value === null ? '' : String(isShare(key) ? Math.round(value * 1000) / 10 : value))

/** How much a number moved, such as `up 40%`; null with no number after, or nothing to compare with. */
export function changeText({ before, after }: Pick<ResultNumber, 'before' | 'after'>): string | null {
  if (after === null) return null
  if (after === before) return 'no change'
  if (before === 0) return null
  const share = Math.round((Math.abs(after - before) / before) * 100)
  return `${after > before ? 'up' : 'down'} ${share < 1 ? 'less than 1' : share.toLocaleString('en-US')}%`
}

/** The number that went up the most for its size, or null while none did. */
export function bestResult(numbers: ResultNumber[]): (ResultNumber & { after: number; afterAt: string }) | null {
  const up = numbers.filter((n): n is ResultNumber & { after: number; afterAt: string } => n.after !== null && n.afterAt !== null && n.after > n.before)
  return up.sort((a, b) => b.after / b.before - a.after / a.before)[0] ?? null
}

/** The result as another owner reads it, worked out from the two numbers and their days. */
export function resultSentence(n: NonNullable<ReturnType<typeof bestResult>>): string {
  const days = Math.round((Date.parse(n.afterAt) - Date.parse(n.beforeAt)) / DAY_MS)
  return `${PHRASES[n.key]} went from ${fmt(n.key, n.before)} to ${fmt(n.key, n.after)} in ${days} ${days === 1 ? 'day' : 'days'}`
}

/** What the rep typed in the results form. */
export type ResultFields = { numbers: { key: string; before: string; beforeAt: string; after: string; afterAt: string }[]; business: string; did: string; agreed: boolean }

function parseNumber(key: NumberKey, typed: string): number | null | undefined {
  const cleaned = typed.replace(/[$,%\s]/g, '')
  if (!cleaned) return null
  const n = Number(cleaned)
  if (!Number.isFinite(n) || n < 0 || (isShare(key) && n > 100)) return undefined
  return isShare(key) ? n / 100 : n
}

const isDay = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().startsWith(s)

/**
 * Checks the results form. `agreedOn` keeps its first day while the client's yes
 * stands. Permission needs a number that went up, because that is what is shared.
 */
export function parseResults(raw: ResultFields, today: string, agreedBefore: string | null = null): { ok: true; results: DealResults } | { ok: false; error: string } {
  const no = (error: string) => ({ ok: false as const, error })
  const numbers: ResultNumber[] = []
  for (const typed of raw.numbers) {
    const key = NUMBER_KEYS.find((k) => k === typed.key)
    if (!key || numbers.some((n) => n.key === key)) return no('Pick each number once.')
    const name = NUMBER_NAMES[key]
    const before = parseNumber(key, typed.before)
    const after = parseNumber(key, typed.after)
    if (before === undefined || after === undefined) return no(`${name}: enter a number${isShare(key) ? ' from 0 to 100' : ', like 120'}.`)
    if (before === null) return no(`${name}: enter the number from before the work.`)
    if (!isDay(typed.beforeAt)) return no(`${name}: pick the day of the number before.`)
    if (after !== null && !isDay(typed.afterAt)) return no(`${name}: pick the day of the number after.`)
    if (after !== null && typed.afterAt <= typed.beforeAt) return no(`${name}: the number after must be from a later day.`)
    numbers.push({ key, before, beforeAt: typed.beforeAt, after, afterAt: after === null ? null : typed.afterAt })
  }
  const business = raw.business.trim()
  const did = raw.did.trim()
  if (business.length > 80) return no('Keep the business under 80 characters.')
  if (did.length > 240) return no('Keep what you automated under 240 characters.')
  if (raw.agreed && !bestResult(numbers)) return no('Add a number that went up before sharing the result.')
  if (raw.agreed && (!business || !did)) return no(business ? 'Fill in what you automated.' : 'Fill in the business.')
  return { ok: true, results: { numbers, business, did, agreedOn: raw.agreed ? (agreedBefore ?? today) : null } }
}
