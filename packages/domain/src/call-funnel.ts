/**
 * The funnel as an owner tells it on a call: enquiries for whatever period they
 * think in, then the share that gets through each stage. A model picks the
 * numbers out; the periods, the gap and what winning it back brings are code.
 * Browser-safe: no Node imports.
 */
import type { Said } from './call.ts'
import { percent } from './format.ts'
import { FUNNEL_STAGES, funnel, type FunnelStage, type PerPeriod, perPeriod, PERIODS, type RecoveryCase } from './funnel.ts'

/** The periods an owner counts in. */
export const SAID_PERIODS = ['day', 'week', 'month', 'year'] as const
export type SaidPeriod = (typeof SAID_PERIODS)[number]

/** What the owner may say about their funnel, besides the enquiries (heard as leads) and the average sale. */
export const FUNNEL_KEYS = ['workdays', ...FUNNEL_STAGES, 'contacts', 'urgency'] as const
export type FunnelKey = (typeof FUNNEL_KEYS)[number]
/** What they said. Every quote is in the transcript word for word. */
export type SaidFunnel = Partial<Record<FunnelKey, Said>> & { enquiries?: Said & { per: SaidPeriod } }

/** What an enquiry should get without anyone having to remember. The owner says yes or no to each. */
export const SYSTEM_CHECKS = {
  fast: { name: 'Answered In Seconds', ask: 'Does every enquiry get an answer within seconds, after hours too?' },
  qualifies: { name: 'Asked What They Need', ask: 'Does something find out what they need before anyone calls them?' },
  books: { name: 'Booked In', ask: 'Can they book a time without waiting for a call back?' },
  confirms: { name: 'Reminded', ask: 'Do they get a confirmation and a reminder?' },
  logs: { name: 'Saved In A CRM', ask: 'Does every enquiry land in a CRM on its own?' },
} as const
export type SystemCheck = keyof typeof SYSTEM_CHECKS
export const SYSTEM_CHECK_KEYS = Object.keys(SYSTEM_CHECKS) as SystemCheck[]
export type SaidChecks = Partial<Record<SystemCheck, { yes: boolean; quote: string; at: number }>>

/** Days a week they are open, used only until they say. */
const USUAL_WORKDAYS = 5

const daysOf = (f: SaidFunnel) => f.workdays?.value ?? USUAL_WORKDAYS

/** A count for the period they said, for a year. */
export const yearly = (count: number, per: SaidPeriod, f: SaidFunnel): number => perPeriod(count, per, daysOf(f)).year

/** The share of all enquiries that become customers, from the stages they said. Undefined without the first and the last. */
export function closeOfAll(f: SaidFunnel): number | undefined {
  if (!f.reached || !f.closed) return undefined
  return FUNNEL_STAGES.reduce((share, s) => share * (f[s]?.value ?? 1), 1)
}

/** The share they said gets through each stage, for weighing a fix that works on it. */
export const saidStages = (f: SaidFunnel): Partial<Record<FunnelStage, number>> => Object.fromEntries(FUNNEL_STAGES.flatMap((s) => (f[s] ? [[s, f[s].value]] : [])))

/** What to ask, in the order an enquiry travels. The days they are open matter only to a daily count. */
export function funnelToAsk(f: SaidFunnel, saleSaid: boolean): (FunnelKey | 'enquiries' | 'sale')[] {
  const open: (FunnelKey | 'enquiries' | 'sale')[] = []
  if (!f.enquiries) open.push('enquiries')
  if (f.enquiries?.per === 'day' && !f.workdays) open.push('workdays')
  open.push(...FUNNEL_STAGES.filter((s) => !f[s]))
  if (!saleSaid) open.push('sale')
  return open
}

const STAGE_SAID: Record<FunnelStage, (share: string) => string> = {
  reached: (x) => `you get back to about ${x}`,
  booked: (x) => `about ${x} of those book`,
  showed: (x) => `about ${x} of those show up`,
  closed: (x) => `about ${x} of those buy`,
}

/** Their numbers said back to them, for the rep to read out. Null until there are enquiries and one share. */
export function restate(f: SaidFunnel): string | null {
  const said = FUNNEL_STAGES.filter((s) => f[s])
  if (!f.enquiries || !said.length) return null
  const parts = said.map((s) => STAGE_SAID[s](percent(f[s]!.value)))
  // "Of those" needs the stage before it.
  if (said[0] !== 'reached') parts[0] = parts[0]!.replace(' of those', '')
  const start = `So about ${f.enquiries.value.toLocaleString('en-US')} a ${f.enquiries.per}`
  return `${[start, ...parts.slice(0, -1)].join(', ')}, and ${parts.at(-1)}?`
}

export type FunnelGap = {
  /** The stage where winning people back brings the most. */
  stage: Exclude<FunnelStage, 'closed'>
  /** How many drop out there. */
  lost: PerPeriod
  /** What winning part of them back adds. `revenue` is null until they say what a sale is worth. */
  recovery: Record<RecoveryCase, { sales: PerPeriod; revenue: PerPeriod | null }>
  /** What the rep says: half of the realistic case. */
  say: { sales: PerPeriod; revenue: PerPeriod | null }
  /** False when a day is counted on the usual five days a week. */
  daysSaid: boolean
}

/** The gap and what part of it is worth, once they said their enquiries, how many they reach and how many buy. */
export function funnelGap(f: SaidFunnel, sale: number | null): FunnelGap | null {
  if (!f.enquiries || !f.reached || !f.closed) return null
  const rates = { ...saidStages(f), closed: f.closed.value }
  const { stages } = funnel({ enquiries: { count: f.enquiries.value, per: f.enquiries.per }, workdaysPerWeek: daysOf(f), rates, sale: sale ?? 0 })
  // Who buys is the owner's own selling; the stages before it are what a system can fix.
  const worst = stages.filter((s) => s.stage !== 'closed').reduce((a, b) => (b.recovery.realistic.sales.year > a.recovery.realistic.sales.year ? b : a))
  const half = (p: PerPeriod) => Object.fromEntries(PERIODS.map((k) => [k, p[k] / 2])) as PerPeriod
  const of = (c: RecoveryCase) => ({ sales: worst.recovery[c].sales, revenue: sale === null ? null : worst.recovery[c].revenue })
  const realistic = of('realistic')
  return {
    stage: worst.stage as FunnelGap['stage'],
    lost: worst.gap,
    recovery: { worst: of('worst'), realistic, best: of('best') },
    say: { sales: half(realistic.sales), revenue: realistic.revenue && half(realistic.revenue) },
    daysSaid: f.workdays !== undefined,
  }
}

export type WaitingCost = {
  /** Where the most customers are lost. */
  stage: FunnelGap['stage']
  /** The owner's own numbers, in the order the sum multiplies them. */
  enquiries: number
  per: SaidPeriod
  /** The share that gets through each stage before it. */
  before: { stage: FunnelStage; share: number }[]
  /** The share that drops out there. */
  lost: number
  /** The share that gets through each stage after it. */
  after: { stage: FunnelStage; share: number }[]
  sale: number
  /** Days a week they are open, once they say. */
  days: number | null
  /** What the lost ones would have bought. `day` is null until they say how many days they are open. */
  amount: { day: number | null; week: number; month: number }
}

/**
 * What the gap costs at the owner's own rates, with nothing assumed: every
 * enquiry lost at the stage, not a share a fix might win back. Null when a
 * number the sum needs was not said.
 */
export function waitingCost(f: SaidFunnel, sale: number): WaitingCost | null {
  if (f.enquiries?.per === 'day' && !f.workdays) return null
  const gap = funnelGap(f, sale)
  if (!gap || !f.enquiries) return null
  const { value: enquiries, per } = f.enquiries
  const said = FUNNEL_STAGES.flatMap((stage) => (f[stage] ? [{ stage, share: f[stage].value }] : []))
  const at = said.findIndex((s) => s.stage === gap.stage)
  const [before, after] = [said.slice(0, at), said.slice(at + 1)]
  const lost = 1 - said[at]!.share
  const each = perPeriod([...before, ...after].reduce((n, s) => n * s.share, enquiries * lost * sale), per, daysOf(f))
  if (!(each.year > 0)) return null
  return { stage: gap.stage, enquiries, per, before, lost, after, sale, days: f.workdays?.value ?? null, amount: { day: f.workdays ? each.day : null, week: each.week, month: each.month } }
}
