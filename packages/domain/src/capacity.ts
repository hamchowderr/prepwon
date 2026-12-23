/**
 * How much work a business can take, how much of that sits empty, and what one
 * more is worth. Only numbers the owner said: there is no usual one to fall back
 * on. A model picks them out; the sums here are code. Browser-safe.
 */
export const CAPACITY_KEYS = ['room', 'empty', 'worth'] as const
export type CapacityKey = (typeof CAPACITY_KEYS)[number]

/** What an industry counts its room in: filled again each week (cleanings), or held until it ends (doors, open cases). */
export type CapacityUnit = { one: string; many: string; per: 'week' | 'once' }

export const DEFAULT_UNIT: CapacityUnit = { one: 'opening', many: 'openings', per: 'week' }

export type CapacitySums = {
  room: number
  empty: number
  taken: number
  /** The empty share, 0-1. */
  share: number
  /** What the empty ones would bring in over a month, before costs. Null when their worth was not said or they do not repeat each week. */
  monthly: number | null
}

/** The sums, or null until both the room and the empty part are said and agree with each other. */
export function capacitySums(v: Partial<Record<CapacityKey, number>>, unit: CapacityUnit = DEFAULT_UNIT): CapacitySums | null {
  const { room, empty, worth } = v
  if (room === undefined || empty === undefined || room <= 0 || empty < 0 || empty > room) return null
  return { room, empty, taken: room - empty, share: empty / room, monthly: worth === undefined || unit.per === 'once' ? null : (empty * worth * 52) / 12 }
}

const plain = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()

/** Whether a quote is really in the lines, word for word; case and punctuation do not count. */
export function wasSaid(quote: string, lines: string[]): boolean {
  const q = plain(quote)
  return q !== '' && ` ${plain(lines.join(' '))} `.includes(` ${q} `)
}
