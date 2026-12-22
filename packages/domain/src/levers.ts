/**
 * The profit formula, in plain code. A model only picks numbers out of a
 * conversation; every money figure is worked out here. Browser-safe: no Node imports.
 */
export const LEVERS = ['leads', 'conv', 'tx', 'sale', 'margin'] as const
export type Lever = (typeof LEVERS)[number]

/** A stage a fix works on beside its lever: keeping the customers a business already has. */
export type FixStage = 'stay'

/**
 * The customers a business already has: how many today, and the share still there
 * a year later. Both are optional, and the formula counts them only when both are known.
 */
export const BASE_INPUTS = ['existing', 'stay'] as const
export type BaseInput = (typeof BASE_INPUTS)[number]

/** Every number an owner may say: the five levers, then the two about existing customers. */
export const NUMBER_KEYS = [...LEVERS, ...BASE_INPUTS] as const
export type NumberKey = (typeof NUMBER_KEYS)[number]

export type Values = Record<Lever, number> & Partial<Record<BaseInput, number>>

/** A playbook's numbers: margin is null when no page publishes what a sale leaves before overhead. */
export type PlaybookValues = Omit<Values, 'margin'> & { margin: number | null }

/** Usual numbers where some are not published: a null one is asked, never guessed. */
export type UsualValues = Record<Lever, number | null> & Partial<Record<BaseInput, number>>

/** The usual numbers that are published. */
export function publishedValues(v: UsualValues): Partial<Values> {
  return Object.fromEntries(Object.entries(v).filter(([, n]) => n !== null)) as Partial<Values>
}

/** Whether all five levers are known, so the formula can run. */
export function hasFive(v: Partial<Values>): v is Values {
  return LEVERS.every((l) => v[l] !== undefined)
}

/**
 * `margin` is gross everywhere: the share of a sale left after the labor and
 * materials for that job, because that is what one more sale adds. Net profit,
 * after overhead too, never goes in it.
 */
export const LEVER_INFO: Record<Lever, { name: string; unit: string }> = {
  leads: { name: 'Leads', unit: 'enquiries a year' },
  conv: { name: 'Conversion', unit: 'become customers' },
  tx: { name: 'Transactions', unit: 'per customer a year' },
  sale: { name: 'Average sale', unit: 'per purchase' },
  margin: { name: 'Kept From Each Sale Before Overhead', unit: 'after the labor and materials for the job' },
}

export const BASE_INFO: Record<BaseInput, { name: string; unit: string }> = {
  existing: { name: 'Customers Today', unit: 'already buying' },
  stay: { name: 'Stay Each Year', unit: 'still customers a year later' },
}

/** Whether both numbers about existing customers are known. */
export function hasBase(v: Partial<Values>): v is Partial<Values> & Record<BaseInput, number> {
  return v.existing !== undefined && v.stay !== undefined
}

/** A share leaving each month, as the share still there after a year. */
export function stayFromMonthlyLoss(monthly: number): number {
  return (1 - monthly) ** 12
}

/** A year's customers, revenue and profit before overhead. Existing customers who leave during the year count for half of it. */
export function calc(v: Values) {
  const existing = hasBase(v) ? v.existing * (v.stay + (1 - v.stay) / 2) : 0
  const customers = existing + v.leads * v.conv
  const revenue = customers * v.tx * v.sale
  return { customers, revenue, profit: revenue * v.margin }
}

/** Extra profit a year if one lever rises by `pct` (0.1 = 10%). */
export function liftGain(v: Values, lever: Lever, pct = 0.1): number {
  const after = { ...v, [lever]: v[lever] * (1 + pct) }
  return calc(after).profit - calc(v).profit
}

/**
 * Extra profit this year if a fix keeps `pct` of the existing customers who would
 * have left. Null until both numbers about existing customers are known.
 */
export function keepGain(v: Values, pct = 0.1): number | null {
  if (!hasBase(v)) return null
  return calc({ ...v, stay: v.stay + (1 - v.stay) * pct }).profit - calc(v).profit
}

/**
 * What a fix adds a year. One that keeps customers is valued on the existing
 * customers once they are known; any other, and any before then, on its lever.
 */
export function fixGain(v: Values, fix: { lever: Lever; stage?: FixStage | null }, pct = 0.1): number {
  return (fix.stage === 'stay' ? keepGain(v, pct) : null) ?? liftGain(v, fix.lever, pct)
}

/** Merge numbers a user said over caller-supplied estimates. */
export function valuesWithEstimates(said: Partial<Values>, estimates: Values): Values {
  return { ...estimates, ...said } as Values
}

/**
 * The lever whose lift adds the most profit a year. `lifts` gives each lever's
 * lift as a fraction (default 0.1 for all). Without existing customers the profit
 * formula is a product, so equal lifts tie exactly; a tie goes to conversion, then
 * to the order of LEVERS.
 */
export function weakestLever(v: Values, lifts: Partial<Record<Lever, number>> = {}): Lever {
  const gains = LEVERS.map((lever) => ({ lever, gain: liftGain(v, lever, lifts[lever] ?? 0.1) }))
  const best = Math.max(...gains.map((g) => g.gain))
  const tol = Math.abs(best) * 1e-9
  const tied = gains.filter((g) => best - g.gain <= tol).map((g) => g.lever)
  return tied.includes('conv') ? 'conv' : tied[0]!
}
