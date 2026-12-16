/**
 * The profit formula, in plain code. A model only picks numbers out of a
 * conversation; every money figure is worked out here. Browser-safe: no Node imports.
 */
export const LEVERS = ['leads', 'conv', 'tx', 'sale', 'margin'] as const
export type Lever = (typeof LEVERS)[number]
export type Values = Record<Lever, number>

export const LEVER_INFO: Record<Lever, { name: string; unit: string }> = {
  leads: { name: 'Leads', unit: 'enquiries a year' },
  conv: { name: 'Conversion', unit: 'become customers' },
  tx: { name: 'Transactions', unit: 'per customer a year' },
  sale: { name: 'Average sale', unit: 'per purchase' },
  margin: { name: 'Margin', unit: 'kept after costs' },
}

export function calc(v: Values) {
  const customers = v.leads * v.conv
  const revenue = customers * v.tx * v.sale
  return { customers, revenue, profit: revenue * v.margin }
}

/** Extra profit a year if one lever rises by `pct` (0.1 = 10%). */
export function liftGain(v: Values, lever: Lever, pct = 0.1): number {
  const after = { ...v, [lever]: v[lever] * (1 + pct) }
  return calc(after).profit - calc(v).profit
}

/** Merge numbers a user said over caller-supplied estimates. */
export function valuesWithEstimates(said: Partial<Values>, estimates: Values): Values {
  return { ...estimates, ...said } as Values
}

/**
 * The lever whose lift adds the most profit a year. `lifts` gives each lever's
 * lift as a fraction (default 0.1 for all). The profit formula is a product, so
 * equal lifts tie exactly; a tie goes to conversion, then to the order of LEVERS.
 */
export function weakestLever(v: Values, lifts: Partial<Record<Lever, number>> = {}): Lever {
  const gains = LEVERS.map((lever) => ({ lever, gain: liftGain(v, lever, lifts[lever] ?? 0.1) }))
  const best = Math.max(...gains.map((g) => g.gain))
  const tol = Math.abs(best) * 1e-9
  const tied = gains.filter((g) => best - g.gain <= tol).map((g) => g.lever)
  return tied.includes('conv') ? 'conv' : tied[0]!
}
