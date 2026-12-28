/**
 * Funnel math: follows enquiries stage by stage to a sale, and prices the ones
 * that drop out. Every rate is an input; no industry defaults live here. The
 * five levers in `levers.ts` cover margin and how often a customer buys.
 * Browser-safe: no Node imports.
 */
export const PERIODS = ['day', 'week', 'month', 'year', 'threeYears'] as const
export type Period = (typeof PERIODS)[number]
/** One figure in every period. A day is a working day. */
export type PerPeriod = Record<Period, number>

/** The stages after an enquiry arrives, in order. */
export const FUNNEL_STAGES = ['reached', 'booked', 'showed', 'closed'] as const
export type FunnelStage = (typeof FUNNEL_STAGES)[number]

/** The share of a stage's gap a fix wins back. */
export const RECOVERY = { worst: 0.1, realistic: 0.2, best: 0.33 } as const
export type RecoveryCase = keyof typeof RECOVERY

const WEEKS_A_YEAR = 52
const RECOVERY_CASES = Object.keys(RECOVERY) as RecoveryCase[]

const byPeriod = (f: (p: Period) => number) => Object.fromEntries(PERIODS.map((p) => [p, f(p)])) as PerPeriod
const byCase = <T>(f: (share: number) => T) => Object.fromEntries(RECOVERY_CASES.map((c) => [c, f(RECOVERY[c])])) as Record<RecoveryCase, T>

/** How many of each period a year holds, so all periods come from one yearly figure and agree. */
function periodsAYear(workdaysPerWeek: number): PerPeriod {
  return { day: WEEKS_A_YEAR * workdaysPerWeek, week: WEEKS_A_YEAR, month: 12, year: 1, threeYears: 1 / 3 }
}

/** A count or an amount said for one period, given in every period. */
export function perPeriod(amount: number, period: Period, workdaysPerWeek: number): PerPeriod {
  if (!(workdaysPerWeek > 0 && workdaysPerWeek <= 7)) throw new RangeError('workdaysPerWeek must be above 0 and at most 7')
  const n = periodsAYear(workdaysPerWeek)
  // Dividing by the ratio keeps the said period's own figure exact.
  return byPeriod((p) => amount / (n[p] / n[period]))
}

export type FunnelInput = {
  enquiries: { count: number; per: Period }
  workdaysPerWeek: number
  /** Share of the stage before that gets through, 0-1. A stage left out is skipped, not guessed. */
  rates: Partial<Record<Exclude<FunnelStage, 'closed'>, number>> & { closed: number }
  /** Value of one sale. */
  sale: number
}

export type StageResult = {
  stage: FunnelStage
  /** How many got through this stage. */
  through: PerPeriod
  /** How many dropped out at this stage. */
  gap: PerPeriod
  /** What winning back part of the gap adds, closed at the business's own rates for the later stages. */
  recovery: Record<RecoveryCase, { recovered: PerPeriod; sales: PerPeriod; revenue: PerPeriod }>
}

/** Enquiries followed to sales. Revenue counts one sale per customer won. */
export function funnel({ enquiries, workdaysPerWeek, rates, sale }: FunnelInput) {
  const every = (x: number) => perPeriod(x, enquiries.per, workdaysPerWeek)
  const known = FUNNEL_STAGES.filter((s) => rates[s] !== undefined)
  let count = enquiries.count
  const stages = known.map((stage, i): StageResult => {
    const through = count * rates[stage]!
    const gap = count - through
    const closeFromHere = known.slice(i + 1).reduce((share, s) => share * rates[s]!, 1)
    count = through
    return {
      stage,
      through: every(through),
      gap: every(gap),
      recovery: byCase((share) => {
        const recovered = gap * share
        const sales = recovered * closeFromHere
        return { recovered: every(recovered), sales: every(sales), revenue: every(sales * sale) }
      }),
    }
  })
  return {
    enquiries: every(enquiries.count),
    stages,
    sales: every(count),
    revenue: every(count * sale),
    /** What one enquiry is worth on average, whether or not it becomes a sale. */
    enquiryValue: known.reduce((value, s) => value * rates[s]!, sale),
  }
}

/** What one customer is worth over the years they stay. */
export function customerValue({ sale, purchasesPerYear, years }: { sale: number; purchasesPerYear: number; years: number }): number {
  return sale * purchasesPerYear * years
}

/**
 * How many customers a business has had, as a range: the years it has run times
 * the customers it wins a year now, and half of that, because most businesses
 * won fewer when they were younger. An estimate until the owner counts them.
 * Null for a first year or with no customers a year.
 */
export function pastCustomers({ years, customersPerYear }: { years: number; customersPerYear: number }): { low: number; high: number } | null {
  if (!(years > 0 && customersPerYear > 0)) return null
  // Two digits: more would claim to know the list.
  const about = (n: number) => Number(n.toPrecision(2))
  const all = years * customersPerYear
  return { low: about(all / 2), high: about(all) }
}

/** Share of a list that buys again: cold is old leads, warm is open quotes and past customers. */
export const LIST_RATES = { cold: [0.002, 0.005, 0.01, 0.02], warm: [0.03, 0.06, 0.1] } as const
export type ListType = keyof typeof LIST_RATES

/** What one campaign to a dormant list brings at each rate. A one-off total, not a yearly figure. */
export function dormantList({ contacts, type, sale }: { contacts: number; type: ListType; sale: number }) {
  return LIST_RATES[type].map((rate) => {
    const sales = contacts * rate
    return { rate, sales, revenue: sales * sale }
  })
}

/**
 * A yearly growth goal in dollars, worked back to the extra customers and
 * opportunities it takes. Null when there is no sale value or close rate to divide by.
 */
export function goalToOpportunities({ goal, sale, closeRate, workdaysPerWeek }: { goal: number; sale: number; closeRate: number; workdaysPerWeek: number }) {
  if (!(sale > 0 && closeRate > 0)) return null
  const customers = goal / sale
  return {
    customers: perPeriod(customers, 'year', workdaysPerWeek),
    opportunities: perPeriod(customers / closeRate, 'year', workdaysPerWeek),
  }
}
