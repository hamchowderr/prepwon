/**
 * Who has a say besides the owner. Asked before the next step, because a partner
 * who first hears about the call at the end can stop it there. The question is
 * fixed text: a model only reports the answer and the owner's words. Browser-safe.
 */
import type { Line } from './call.ts'
import { wasSaid } from './capacity.ts'

export const WHO_ELSE = {
  name: 'Who Else Decides',
  ask: 'Besides you, who else has a say in a decision like this?',
  why: 'Someone who first hears about it at the end can stop it there.',
}

/** The owner's answer. `role` is null when they named nobody, as in "it is just me". */
export type Decider = { role: string | null; quote: string; at: number }

/** What a model heard, before its words are checked. */
export type HeardDecider = Pick<Decider, 'role' | 'quote'>

/** The answer after new lines. It counts only when the owner said the words, and a person they named is never lost to a later "it is up to me". */
export function heardDecider(have: Decider | null, heard: HeardDecider | null | undefined, lines: Line[], at: number): Decider | null {
  if (!heard || !wasSaid(heard.quote, lines.filter((l) => !l.rep).map((l) => l.text))) return have
  const role = heard.role?.trim() || null
  return have?.role && !role ? have : { role, quote: heard.quote, at }
}
