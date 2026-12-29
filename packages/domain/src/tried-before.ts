/**
 * What the owner already tried for a problem. Asked before any pushback, so the
 * rep does not offer the same thing again. The question is fixed text: a model
 * only reports the owner's words. Browser-safe.
 */
import type { CallState } from './call.ts'
import { wasSaid } from './capacity.ts'

export const TRIED_BEFORE = {
  name: 'What They Tried Before',
  ask: 'What have you tried for this, what worked and what didn’t?',
  why: 'A tool or provider may have let them down. Hear it now, so you do not offer the same thing again.',
}

/** Whether to ask it now: they named a problem, and neither answered this nor was asked it yet. */
export function askTried(s: Pick<CallState, 'problem' | 'gap' | 'tried' | 'transcript'>): boolean {
  return !!(s.problem || s.gap) && !s.tried && !wasSaid(TRIED_BEFORE.ask, s.transcript.filter((l) => l.rep).map((l) => l.text))
}
