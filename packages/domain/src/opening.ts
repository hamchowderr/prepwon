/**
 * What a rep says in the first minutes, before the first step: what the call is
 * for, have a pen ready, what made them book. Fixed text, or the company's own
 * words from Settings. Browser-safe.
 */
import type { CallState } from './call.ts'

export const OPENING = {
  purpose: { name: 'What The Call Is For', line: 'Today I want to understand how your business runs and what gets in the way. If I can help, I will show you how. If I can’t, I will say so.' },
  pen: { name: 'Have A Pen Ready', line: 'Do you have a pen and paper close by? We will go through some of your numbers, and it helps to have them in front of you.' },
  booked: { name: 'What Made Them Book', line: 'Before we start, what made you book this call?' },
} as const
export type OpeningKey = keyof typeof OPENING
export const OPENING_KEYS = Object.keys(OPENING) as OpeningKey[]

/** The lines a company wrote itself. One not in here is the standard line. */
export type OwnOpening = Partial<Record<OpeningKey, string>>

export type OpeningLine = { key: OpeningKey; name: string; line: string }

/** The three lines, with the company's own in place of the standard ones. */
export function openingLines(own: OwnOpening = {}): OpeningLine[] {
  return OPENING_KEYS.map((key) => ({ key, name: OPENING[key].name, line: own[key] || OPENING[key].line }))
}

/** After this long the opening is over, even if nothing the reader knows was said. */
export const OPENING_SECONDS = 240

/** Whether the call is still opening: until its first step is done, the owner says something to work with, or the opening minutes pass. */
export function stillOpening(s: CallState): boolean {
  if (s.step > 0 || s.goal || s.gap || s.problem || s.pushbacks?.length) return false
  const begun = s.transcript[0]?.at ?? 0
  if ((s.transcript.at(-1)?.at ?? 0) - begun > OPENING_SECONDS) return false
  // What an earlier call or the report gave is there before anyone speaks, at 0.
  return ![s.said, s.capacity, s.funnel, s.checks, s.work].some((group) => Object.values(group ?? {}).some((n) => n.at > 0))
}

/** The lines while the call is still opening. On a second call the recap of the last one takes their place. */
export function openingNow(s: CallState): OpeningLine[] | null {
  return s.opening?.length && !s.recap?.length && stillOpening(s) ? s.opening : null
}
