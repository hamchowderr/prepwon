/**
 * What is published about each industry's funnel, and the rules that turn it into
 * estimates for one business. The figures are in `funnel-figures.ts`.
 * Browser-safe.
 */
import { FUNNEL_FIGURES } from './funnel-figures.ts'
import type { FunnelStage } from './funnel.ts'

/** The page a figure was read on. */
export type FigureSource = {
  url: string
  publisher: string
  /** Year of the data or, when that is not given, of the page. */
  year: number
  /** The publisher sells software, leads or services that fix what the figure measures. */
  vendor: boolean
}

/** A published range. `low` equals `high` when the page gives one number. Rates are shares from 0 to 1. */
export type Figure = {
  low: number
  high: number
  /** Who or what was measured. Says so when it is the nearest thing measured, not this industry. */
  who: string
  /** One page, or two when each end comes from its own. */
  sources: FigureSource[]
}

/**
 * The share that gets through a stage. Most published rates are a share of all
 * enquiries, not of the stage before: multiplying one by the earlier stages
 * would count the same drop twice, so each says what it is a share of.
 */
export type StageRate = Figure & { from: 'enquiry' | Exclude<FunnelStage, 'closed'> }

/** The value of one sale of one kind of work. */
export type ServiceSale = Figure & {
  name: string
  /** The variant it belongs to, by id. Left out when it fits all of them. */
  kind?: string
}

/** Null means nobody publishes it: it is asked on the call, never guessed. */
export type FunnelNumbers = {
  rates: Record<FunnelStage, StageRate | null>
  /** Empty when no page gives a price in dollars. */
  sales: ServiceSale[]
  purchasesPerYear: Figure | null
  yearsKept: Figure | null
  costPerLead: Figure | null
  /** Cost to win a customer, as a share of the first sale. */
  costToWin: Figure | null
  /** Marketing spend as a share of revenue. */
  marketingShare: Figure | null
  /** Share of a list that answers one campaign: cold is old leads, warm is past customers. */
  listResponse: { cold: Figure | null; warm: Figure | null }
  /** Yearly sales per member of staff, at businesses with 5 to 49. */
  revenuePerEmployee: Figure | null
}

/** One industry's figures; a variant replaces only what is published for it alone. */
export type IndustryFigures = FunnelNumbers & { kinds?: Record<string, Partial<Omit<FunnelNumbers, 'rates' | 'sales'>> & { rates?: Partial<FunnelNumbers['rates']> }> }

/** The figures for a business, by its playbook and its kind. Null for an industry outside the library. */
export function funnelNumbersFor(playbookId: string, kind: string | null): FunnelNumbers | null {
  const industry = FUNNEL_FIGURES[playbookId]
  if (!industry) return null
  const { kinds, ...all } = industry
  const own = (kind && kinds?.[kind]) || {}
  return {
    ...all,
    ...own,
    rates: { ...all.rates, ...own.rates },
    sales: all.sales.filter((s) => !s.kind || !kind || s.kind === kind),
  }
}

/** Years before a figure is looked up again. */
const FRESH_YEARS = 3

/** Whether any page behind a figure is more than three years old. */
export const needsRecheck = (figure: Figure, thisYear: number): boolean => figure.sources.some((s) => thisYear - s.year > FRESH_YEARS)

export type Range = Pick<Figure, 'low' | 'high'>

/** A business's yearly sales, from how many people work there. Null when no page gives sales per employee. */
export function revenueFromStaff(numbers: FunnelNumbers, staff: Range): Range | null {
  const each = numbers.revenuePerEmployee
  return each && { low: staff.low * each.low, high: staff.high * each.high }
}

/** How many customers buy in a year, from yearly sales and what each spends. Null when a customer spends nothing. */
export function customersFromRevenue(revenue: Range, sale: Range, purchasesPerYear: Range): Range | null {
  const spend = { low: sale.low * purchasesPerYear.low, high: sale.high * purchasesPerYear.high }
  // The fewest customers is the least sales at the most each, and the other way round.
  return spend.low > 0 ? { low: revenue.low / spend.high, high: revenue.high / spend.low } : null
}
