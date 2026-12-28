/**
 * What happened after a call: won, lost, still open with a next step, nobody
 * came, or the business was not a fit.
 * Browser-safe: no Node imports.
 */

export const DEAL_STAGES = ['open', 'won', 'lost', 'no_show', 'not_fit'] as const
export type DealStage = (typeof DEAL_STAGES)[number]

export const STAGE_NAMES: Record<DealStage, string> = { open: 'Next Step', won: 'Won', lost: 'Lost', no_show: "Didn't Show", not_fit: 'Not A Fit' }

/** A call's outcome as the rep recorded it. */
export type Outcome = {
  stage: DealStage
  /** Why it was won or lost, required for both, or why it was not a fit. Null while open and when nobody came. */
  reason: string | null
  /** What happens next. Required while open. */
  nextStep: string | null
  /** The day of the next step, YYYY-MM-DD. */
  nextAt: string | null
  /** What the deal is worth once, in the org's currency. Null when there was no deal to win. */
  value: number | null
  /** What it is worth every month. Never added to `value`. */
  monthly: number | null
}

export type OutcomeErrors = Partial<Record<'stage' | 'reason' | 'nextStep' | 'nextAt' | 'value' | 'monthly', string>>

export type OutcomeFields = { stage: string; reason: string; nextStep: string; nextAt: string; value: string; monthly: string }

const MAX_TEXT = 500

function validDay(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false
  const d = new Date(`${s}T00:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s
}

/** The amount typed, null when blank, undefined when it is not one. */
function amount(typed: string): number | null | undefined {
  const cleaned = typed.replace(/[$,\s]/g, '')
  if (!cleaned) return null
  const n = Number(cleaned)
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : undefined
}

/** Checks the rep's outcome form. Errors are worded for the form. */
export function parseOutcome(raw: OutcomeFields): { ok: true; outcome: Outcome } | { ok: false; errors: OutcomeErrors } {
  const errors: OutcomeErrors = {}
  const stage = DEAL_STAGES.find((s) => s === raw.stage)
  if (!stage) errors.stage = 'Pick how the call went.'

  const reason = raw.reason.trim()
  const nextStep = raw.nextStep.trim()
  const nextAt = raw.nextAt.trim()
  if (stage === 'won' && !reason) errors.reason = 'Say what closed it.'
  if (stage === 'lost' && !reason) errors.reason = 'Say why they said no.'
  if (reason.length > MAX_TEXT) errors.reason = `Keep it under ${MAX_TEXT} characters.`
  if (stage === 'open' && !nextStep) errors.nextStep = 'Say what happens next.'
  if (nextStep.length > MAX_TEXT) errors.nextStep = `Keep it under ${MAX_TEXT} characters.`
  if (nextAt && !validDay(nextAt)) errors.nextAt = 'Pick a date.'

  const value = amount(raw.value)
  if (value === undefined) errors.value = 'Enter an amount, like 4500.'
  const monthly = amount(raw.monthly)
  if (monthly === undefined) errors.monthly = 'Enter an amount, like 497.'

  // Nothing was up for a decision, so there is no amount to keep.
  const noDeal = stage === 'no_show' || stage === 'not_fit'
  if (!stage || Object.keys(errors).length > 0) return { ok: false, errors }
  return {
    ok: true,
    outcome: {
      stage,
      reason: stage === 'open' || stage === 'no_show' ? null : reason || null,
      nextStep: nextStep || null,
      nextAt: nextAt || null,
      value: noDeal ? null : (value ?? null),
      monthly: noDeal ? null : (monthly ?? null),
    },
  }
}

/** Won out of decided deals (won plus lost); null before any is decided. */
export function winRate(won: number, lost: number): number | null {
  return won + lost === 0 ? null : won / (won + lost)
}

export type DealTally = { open: number; won: number; lost: number; rate: number | null; wonValue: number; wonMonthly: number }

/** Counts open and decided deals, with the win rate and what won deals are worth, once and every month. */
export function tallyDeals(deals: { stage: DealStage; value: number | null; monthly: number | null }[]): DealTally {
  const t = { open: 0, won: 0, lost: 0, wonValue: 0, wonMonthly: 0 }
  for (const d of deals) {
    if (d.stage === 'no_show' || d.stage === 'not_fit') continue
    t[d.stage] += 1
    if (d.stage !== 'won') continue
    t.wonValue += d.value ?? 0
    t.wonMonthly += d.monthly ?? 0
  }
  return { ...t, rate: winRate(t.won, t.lost) }
}

export const NO_PLAYBOOK = 'No Playbook'

/** The win rate of each playbook the reports used, most decided deals first. A call nobody came to, or with a poor fit, says nothing about a playbook. */
export function winRatesByPlaybook(
  deals: { stage: DealStage; value: number | null; monthly: number | null; playbook: string | null }[],
): ({ playbook: string } & DealTally)[] {
  const groups = new Map<string, { stage: DealStage; value: number | null; monthly: number | null }[]>()
  for (const d of deals) {
    if (d.stage === 'no_show' || d.stage === 'not_fit') continue
    const key = d.playbook ?? NO_PLAYBOOK
    groups.set(key, [...(groups.get(key) ?? []), d])
  }
  return [...groups]
    .map(([playbook, list]) => ({ playbook, ...tallyDeals(list) }))
    .sort((a, b) => b.won + b.lost - (a.won + a.lost) || a.playbook.localeCompare(b.playbook))
}

/** How booked calls went from booked to won. Each number is part of the one before it. */
export type CallCounts = { booked: number; showed: number; fit: number; won: number; /** Booked, with no outcome saved yet, so not in the later counts. */ unsaid: number }

/** Counts calls by how they ended; null for one with no outcome yet. */
export function countCalls(stages: (DealStage | null)[]): CallCounts {
  const n = (test: (s: DealStage) => boolean) => stages.filter((s) => s !== null && test(s)).length
  return {
    booked: stages.length,
    showed: n((s) => s !== 'no_show'),
    fit: n((s) => s !== 'no_show' && s !== 'not_fit'),
    won: n((s) => s === 'won'),
    unsaid: stages.filter((s) => s === null).length,
  }
}
