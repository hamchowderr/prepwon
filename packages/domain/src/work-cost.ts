/**
 * What work done by hand costs, added up from the parts an owner says: who does
 * it, for how long, at what cost. Nothing is assumed: a part they did not say is
 * not in the total, and there is no total without the hours and their cost.
 * Browser-safe: no Node imports.
 */
import { SAID_PERIODS, type SaidPeriod } from './call-funnel.ts'
import type { Said } from './call.ts'
import { type PerPeriod, perPeriod } from './funnel.ts'

export const WORK_KEYS = ['people', 'hours', 'teamHours', 'hourly', 'rework', 'tools'] as const
export type WorkKey = (typeof WORK_KEYS)[number]
/** The parts they said. `per` is the period the tools are paid for. */
export type SaidWork = Partial<Record<WorkKey, Said & { per?: SaidPeriod }>>

/** The parts with one more heard. Hours each and hours all together replace one another, so the same time never counts twice. */
export function addWork(work: SaidWork, key: WorkKey, said: Said, per: SaidPeriod | null | undefined): SaidWork {
  // What tools cost means nothing without the period it is paid for.
  if (key === 'tools' && !(per && SAID_PERIODS.includes(per))) return work
  const { teamHours, hours, ...rest } = work
  const kept = key === 'teamHours' ? rest : key === 'hours' ? { ...rest, ...(hours && { hours }) } : work
  return { ...kept, [key]: key === 'tools' ? { ...said, per: per! } : said }
}

export type WorkCost = {
  /** Hours a week, the ones spent putting mistakes right included. */
  hours: number
  cost: Omit<PerPeriod, 'day'>
}

/** What the work costs, or null until the hours and what an hour costs are said. */
export function workCost(w: SaidWork): WorkCost | null {
  const doing = w.teamHours?.value ?? (w.people && w.hours ? w.people.value * w.hours.value : null)
  if (doing === null || !w.hourly) return null
  const hours = doing + (w.rework?.value ?? 0)
  // The weekly, monthly and yearly figures do not depend on the days a week.
  const tools = w.tools?.per ? perPeriod(w.tools.value, w.tools.per, 5).week : 0
  const { day: _day, ...cost } = perPeriod(hours * w.hourly.value + tools, 'week', 5)
  return { hours, cost }
}

/** A reference price for the rep: a tenth of what the work costs a year. */
export const referencePrice = (c: WorkCost): number => c.cost.year / 10
