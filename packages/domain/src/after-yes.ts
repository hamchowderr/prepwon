/**
 * What has to happen on the owner's side between a yes and starting, such as a
 * contract review or a purchase order. Asked before the next step, because a
 * step found after the yes holds up the start. Who Else Decides covers the
 * people; this covers the steps. The question is fixed text: a model only
 * reports the steps and the owner's words. Browser-safe.
 */
import type { Line } from './call.ts'
import { wasSaid } from './capacity.ts'

export const AFTER_YES = {
  name: 'Steps After The Yes',
  ask: 'If you say yes, what has to happen on your side before we can start?',
  why: 'A contract review or a purchase order nobody mentioned can hold up the start for weeks.',
}

/** One step, in the owner's words. `who` is who handles it, when they said. `step` is null when they said nothing is needed. */
export type YesStep = { step: string | null; who: string | null; quote: string }

/** The steps whose quote the owner really said, tidied. */
export function saidSteps(heard: YesStep[], theirs: string[]): YesStep[] {
  return heard.filter((h) => wasSaid(h.quote, theirs)).map((h) => ({ step: h.step?.trim() || null, who: h.who?.trim() || null, quote: h.quote.trim() }))
}

/** The steps after new lines: each once, with who handles it once that is said. "Nothing" stands only while no step is named. */
export function heardSteps(have: YesStep[], heard: YesStep[] | undefined, lines: Line[]): YesStep[] {
  const all = [...have]
  for (const s of saidSteps(heard ?? [], lines.filter((l) => !l.rep).map((l) => l.text))) {
    const i = all.findIndex((x) => x.step?.toLowerCase() === s.step?.toLowerCase())
    if (i < 0) all.push(s)
    else if (s.who && !all[i]!.who) all[i] = { ...all[i]!, who: s.who }
  }
  return all.some((s) => s.step) ? all.filter((s) => s.step) : all
}

/** Each step with who handles it, such as "Contract review (their lawyer)". */
export const stepLines = (steps: YesStep[] | null | undefined): string[] => (steps ?? []).flatMap((s) => (s.step ? [s.step.charAt(0).toUpperCase() + s.step.slice(1) + (s.who ? ` (${s.who})` : '')] : []))
