/**
 * One real time a problem happened. An owner who only says "we miss a lot of
 * calls" is asked for the last one, because a story they lived through says more
 * than a habit. The question is fixed text: a model only reports the owner's
 * words. Browser-safe.
 */
import type { Line } from './call.ts'
import { wasSaid } from './capacity.ts'

export const REAL_EXAMPLE = {
  name: 'Ask For A Real Example',
  ask: 'When was the last time that happened? Walk me through it, step by step.',
  why: 'They named a problem in general terms. One real time shows what it is like for them.',
}

/** The owner's words and when they were said. */
export type OwnerWords = { quote: string; at: number }

/** The words after new lines: the first ones are kept, and only the owner's own count. */
export function heardWords(have: OwnerWords | null, quote: string | null | undefined, lines: Line[], at: number): OwnerWords | null {
  return have ?? (quote && wasSaid(quote, lines.filter((l) => !l.rep).map((l) => l.text)) ? { quote, at } : null)
}
