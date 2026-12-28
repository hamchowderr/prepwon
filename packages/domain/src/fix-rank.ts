/**
 * What a fix wins back a year, from the part of the business it works on, and
 * the order that puts an organisation's fixes in. Price never decides it.
 * Browser-safe.
 */
import { dormantList, FUNNEL_STAGES, funnel, type FunnelStage, pastCustomers } from './funnel.ts'
import type { FunnelNumbers } from './funnel-numbers.ts'
import { keepGain, type Lever, liftGain, type Values } from './levers.ts'
import { sharesOfAll, stageFor, type WorkStage } from './worksheet.ts'

/** The part of a business a service works on. `database`: the past customers and old enquiries it could win back. */
export type FixStage = WorkStage | 'database'

/** The share that gets through each stage, of those at the stage before. */
export type StageShares = Partial<Record<FunnelStage, number>>

export type GainInput = {
  /** What the owner said gets through each stage. */
  said?: StageShares
  /** The industry's published rates, for the stages they did not say. */
  numbers?: FunnelNumbers | null
  /** How long they have been in business, for how many past customers there are to win back. */
  years?: number | null
  /** The lift counted for a fix whose stage has no number, as a fraction. */
  lift?: number
}

/** Each stage's share of those before it, ending at the share of all enquiries who buy. A published share that cannot fit theirs is left out. */
function rates(conv: number, said: StageShares, numbers: FunnelNumbers | null | undefined): StageShares & { closed: number } {
  const usual = numbers ? sharesOfAll(numbers.rates) : {}
  const through: StageShares = {}
  let before = 1
  for (const stage of FUNNEL_STAGES) {
    if (stage === 'closed') break
    const e = usual[stage]
    const share = said[stage] !== undefined ? before * said[stage] : e && (e.low + e.high) / 2
    if (share === undefined || share > before || share < conv || share <= 0) continue
    through[stage] = share / before
    before = share
  }
  return { ...through, closed: conv / before }
}

/**
 * Extra profit a year from a fix. One on a funnel stage wins back the realistic
 * part of those lost there; one that keeps customers is worth those it keeps.
 * Any other, and any whose stage has no number, is worth a lift of its lever.
 */
export function fixGain(v: Values, fix: { lever: Lever; stage?: FixStage | null }, { said = {}, numbers, years = null, lift = 0.1 }: GainInput = {}): number {
  const { stage } = fix
  if (stage === 'database') {
    const past = years === null ? null : pastCustomers({ years, customersPerYear: v.leads * v.conv })
    // The low end twice over: past customers are counted from an estimate, and many have no reason to buy again.
    if (past) return dormantList({ contacts: past.low, type: 'warm', sale: v.sale })[0]!.revenue * v.margin
  }
  if (stage === 'stay' || stage === 'database') return keepGain(v, lift) ?? liftGain(v, fix.lever, lift)
  const at = FUNNEL_STAGES.find((s) => s === stage)
  if (!at) return liftGain(v, fix.lever, lift)
  const through = rates(v.conv, said, numbers)
  // Only people who booked got a quote to follow up, so without that number nobody knows how many quotes were lost.
  const known = at === 'closed' ? through.booked !== undefined || through.showed !== undefined : through[at] !== undefined
  if (!known) return liftGain(v, fix.lever, lift)
  const { stages } = funnel({ enquiries: { count: v.leads, per: 'year' }, workdaysPerWeek: 5, rates: through, sale: v.sale * v.tx })
  return stages.find((s) => s.stage === at)!.recovery.realistic.revenue.year * v.margin
}

/** The stage a service works on: its own, else the only one its lever has. Null when nobody can say. */
export const fixStage = (fix: { lever: Lever; stage?: FixStage | null }): FixStage | null => fix.stage ?? stageFor(fix.lever, null)

/**
 * Services in the order to bring them up before the call, on the usual numbers:
 * those on the stage to look at first, then by what they win back, then the ones
 * with no stage.
 */
export function rankFixes<T extends { name: string; lever: Lever; stage?: FixStage | null }>(services: T[], { first, values, ...input }: GainInput & { first: WorkStage | null; values: Partial<Values> | null }): T[] {
  const closed = input.numbers ? sharesOfAll(input.numbers.rates).closed : undefined
  // Every gain is a product of the five, so an unpublished one changes their size and not their order.
  const v: Values = { leads: 1, conv: closed ? (closed.low + closed.high) / 2 : 1, tx: 1, sale: 1, margin: 1, ...values }
  return services
    .map((service) => {
      const stage = fixStage(service)
      return { service, group: stage === null ? 2 : stage === first ? 0 : 1, gain: fixGain(v, { ...service, stage }, input) }
    })
    .sort((a, b) => a.group - b.group || b.gain - a.gain || a.service.name.localeCompare(b.service.name))
    .map((r) => r.service)
}
