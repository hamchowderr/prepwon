/**
 * What happened after a call: won, lost, or still open with a next step.
 * Browser-safe: no Node imports.
 */

export const DEAL_STAGES = ['open', 'won', 'lost'] as const
export type DealStage = (typeof DEAL_STAGES)[number]

export const STAGE_NAMES: Record<DealStage, string> = { open: 'Next Step', won: 'Won', lost: 'Lost' }

/** A call's outcome as the rep recorded it. */
export type Outcome = {
  stage: DealStage
  /** Why it was won or lost. Required for both; null while open. */
  reason: string | null
  /** What happens next. Required while open. */
  nextStep: string | null
  /** The day of the next step, YYYY-MM-DD. */
  nextAt: string | null
  /** What the deal is worth once, in the org's currency. */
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

  if (!stage || Object.keys(errors).length > 0) return { ok: false, errors }
  return {
    ok: true,
    outcome: {
      stage,
      reason: stage === 'open' ? null : reason,
      nextStep: nextStep || null,
      nextAt: nextAt || null,
      value: value ?? null,
      monthly: monthly ?? null,
    },
  }
}

/** Won out of decided deals (won plus lost); null before any is decided. */
export function winRate(won: number, lost: number): number | null {
  return won + lost === 0 ? null : won / (won + lost)
}

export type DealTally = { open: number; won: number; lost: number; rate: number | null; wonValue: number; wonMonthly: number }

/** Counts deals by stage, with the win rate and what won deals are worth, once and every month. */
export function tallyDeals(deals: { stage: DealStage; value: number | null; monthly: number | null }[]): DealTally {
  const t = { open: 0, won: 0, lost: 0, wonValue: 0, wonMonthly: 0 }
  for (const d of deals) {
    t[d.stage] += 1
    if (d.stage !== 'won') continue
    t.wonValue += d.value ?? 0
    t.wonMonthly += d.monthly ?? 0
  }
  return { ...t, rate: winRate(t.won, t.lost) }
}

export const NO_PLAYBOOK = 'No Playbook'

/** The win rate of each playbook the reports used, most decided deals first. */
export function winRatesByPlaybook(
  deals: { stage: DealStage; value: number | null; monthly: number | null; playbook: string | null }[],
): ({ playbook: string } & DealTally)[] {
  const groups = new Map<string, { stage: DealStage; value: number | null; monthly: number | null }[]>()
  for (const d of deals) {
    const key = d.playbook ?? NO_PLAYBOOK
    groups.set(key, [...(groups.get(key) ?? []), d])
  }
  return [...groups]
    .map(([playbook, list]) => ({ playbook, ...tallyDeals(list) }))
    .sort((a, b) => b.won + b.lost - (a.won + a.lost) || a.playbook.localeCompare(b.playbook))
}
