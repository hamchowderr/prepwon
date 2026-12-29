/**
 * The follow-up page a prospect gets after the call: a few short sections and
 * the price of each chosen service. A model writes the words; code fills every
 * price from the org's own services and strips any amount from the words.
 * Browser-safe: no Node imports.
 */

import { money } from './format.ts'
import type { BlockKey, PageBlocks } from './page-blocks.ts'
import type { Trial } from './trial.ts'

export const SECTION_KINDS = ['goal', 'gap', 'plan', 'next'] as const
export type SectionKind = (typeof SECTION_KINDS)[number]

export const SECTION_HEADINGS: Record<SectionKind, string> = {
  goal: 'What You Want',
  gap: 'Where It Slips Today',
  plan: 'What We Will Build',
  next: 'Next Step',
}

/** What a service costs to run and who bills it, typed by the org, and the most that comes to in a month. The org does not charge it, so it is in no total. */
export type RunningCosts = { runningNote?: string | null; runningLimit?: number | null }

/** `price` is paid once, `monthly` every month. With a `trial`, only the trial's price is paid. `does` and `fixes` are for the page: what the service does, and which of their problems it answers. */
export type PriceLine = { serviceId: string; name: string; price: number | null; monthly?: number | null; does?: string; fixes?: string; trial?: Trial } & RunningCosts

/** A second way to start, beside the page's own lines. The prospect takes one of the two whole. */
export type SecondOption = Pick<FollowUpPage, 'lines' | 'total' | 'monthly'> & {
  /** What the page calls the first way and this one. */
  names: [string, string]
  /** The rep's own pay link for this one. */
  payUrl?: string
}

export type FollowUpPage = {
  version: 1
  headline: string
  intro: string
  sections: { kind: SectionKind; heading: string; body: string }[]
  lines: PriceLine[]
  /** Sum of the one-time prices; null when no line has one. */
  total: number | null
  /** Sum of the monthly prices, never added to `total`; left out when no line has one. */
  monthly?: number
  /** Who the page is from and to. */
  from: string
  to: { name: string; company: string }
  /** What the call and the research support, each with where it came from. Pages from before these have none. */
  blocks?: PageBlocks
  /** Blocks the rep took off the page. */
  hidden?: BlockKey[]
  /** Every line on offer, kept once the prospect accepts only some of them. */
  offered?: PriceLine[]
  second?: SecondOption
  /** The rep added the published example. The agency's own work needs no adding. */
  addExample?: boolean
  /** The name of the way to start the prospect accepted, once there were two. */
  picked?: string
}

/** The org's services by id, as priced in its own database. */
export type PricedService = { id: string; name: string; price: number | null; monthly?: number | null; does?: string; trial?: Trial | null } & RunningCosts

export type PricedLines = Pick<FollowUpPage, 'lines' | 'total' | 'monthly'>

/**
 * The chosen services' lines, priced from the org's services. Unknown and
 * repeated ids are dropped. `trialIds` are the ones offered as their trial;
 * left out, every service that has one.
 */
export function priceLines(serviceIds: string[], services: PricedService[], { fixes = {}, trialIds }: { fixes?: Record<string, string>; trialIds?: string[] } = {}): PricedLines {
  const byId = new Map(services.map((s) => [s.id, s]))
  const seen = new Set<string>()
  const lines: PriceLine[] = []
  for (const id of serviceIds) {
    const s = byId.get(id)
    if (!s || seen.has(id)) continue
    seen.add(id)
    lines.push({
      serviceId: s.id,
      name: s.name,
      price: s.price,
      ...(s.monthly != null && { monthly: s.monthly }),
      ...(s.does && { does: s.does }),
      ...(fixes[id] && { fixes: fixes[id] }),
      ...(s.runningNote && { runningNote: s.runningNote }),
      ...(s.runningLimit != null && { runningLimit: s.runningLimit }),
      ...(s.trial && (trialIds?.includes(id) ?? true) && { trial: s.trial }),
    })
  }
  return { lines, ...totalsOf(lines) }
}

function totalsOf(lines: PriceLine[]): Pick<FollowUpPage, 'total' | 'monthly'> {
  const monthly = monthlyOf(lines)
  return { total: totalOf(lines), ...(monthly !== null && { monthly }) }
}

type Priced = { price: number | null; monthly?: number | null; trial?: Trial | null }

/** What a line charges: a trial's own price in place of the service's two. */
export const lineCharge = ({ price, monthly, trial }: Priced) => (trial ? { price: trial.price, monthly: null } : { price, monthly: monthly ?? null })

const sum = (amounts: (number | null)[]) => {
  const priced = amounts.filter((n) => n !== null)
  return priced.length ? priced.reduce((n, a) => n + a, 0) : null
}

/** Sum of the one-time prices; null when no line has one. */
export const totalOf = (lines: Priced[]) => sum(lines.map((l) => lineCharge(l).price))

/** Sum of the monthly prices; null when no line has one. */
export const monthlyOf = (lines: Priced[]) => sum(lines.map((l) => lineCharge(l).monthly))

/** A one-time and a monthly amount side by side, never summed. `none` when neither is set. */
export function amountsText({ price, monthly }: { price: number | null; monthly?: number | null }, none: string): string {
  const parts = [price === null || (price === 0 && monthly) ? null : money(price), monthly == null ? null : `${money(monthly)}/mo`]
  return parts.filter(Boolean).join(' + ') || none
}

/** A service's running costs in words, apart from its price; null when the org typed none. */
export function runningText({ runningNote, runningLimit }: RunningCosts): string | null {
  if (!runningNote && runningLimit == null) return null
  const note = runningNote && (/[.!?]$/.test(runningNote) ? runningNote : `${runningNote}.`)
  return ['Running costs:', note, runningLimit != null && `Up to ${money(runningLimit)} a month.`, 'Not part of this price.'].filter(Boolean).join(' ')
}

/** What a pay link charges: `once` at payment, `monthly` at payment and every month after. 0 when it charges none. */
export type Charge = { once: number; monthly: number }

/** What a page's prices come to, for its pay link. */
export const chargeOf = ({ total, monthly }: Pick<FollowUpPage, 'total' | 'monthly'>): Charge => ({ once: total ?? 0, monthly: monthly ?? 0 })

/** A charge in words, to the cent because it is about to be paid. The two amounts are never summed. */
export function chargeText({ once, monthly }: Charge): string {
  const exact = (n: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: Number.isInteger(n) ? 0 : 2 }).format(n)
  return [once > 0 ? `${exact(once)} once` : null, monthly > 0 ? `${exact(monthly)} a month` : null].filter(Boolean).join(' and ')
}

/** The page with only the lines the prospect kept. Null when they kept none of the ones on offer. */
export function keepLines(page: FollowUpPage, serviceIds: string[]): FollowUpPage | null {
  const lines = page.lines.filter((l) => serviceIds.includes(l.serviceId))
  if (page.lines.length && !lines.length) return null
  if (lines.length === page.lines.length) return page
  const { monthly: _all, ...rest } = page
  return { ...rest, lines, ...totalsOf(lines), offered: page.lines }
}

/** Which of the two ways to start. */
export type OptionKey = 'first' | 'second'

/**
 * The page once the prospect says yes: with two ways to start, only the one
 * they picked; otherwise the lines they kept. Null when that leaves nothing to
 * agree to.
 */
export function agreedPage(page: FollowUpPage, { serviceIds, option }: { serviceIds?: string[]; option?: OptionKey }): FollowUpPage | null {
  if (!page.second) return serviceIds ? keepLines(page, serviceIds) : page
  if (!option) return null
  const { second, monthly: _first, ...rest } = page
  const { lines } = option === 'second' ? second : page
  return { ...rest, lines, ...totalsOf(lines), picked: second.names[option === 'second' ? 1 : 0] }
}

/** Every service the page offers, in either way to start. */
export const servicesOn = ({ lines, second }: Pick<FollowUpPage, 'lines' | 'second'>) => [...new Set([...lines, ...(second?.lines ?? [])].map((l) => l.serviceId))]

const AMOUNT = /[$€£¥]\s?\d|\d[\d,.]*\s?(k|dollars?|usd)\b/i

/** Drops each sentence that states an amount of money: prices come only from the price lines. */
export function withoutAmounts(text: string): string {
  return (text.match(/[^.!?]+[.!?]*\s*/g) ?? [])
    .filter((s) => !AMOUNT.test(s))
    .join('')
    .trim()
}

/** The pay link the prospect may use. A rep's own link asks for the whole plan, so it goes once they keep only part of it; with two ways to start there is none until they pick. */
export function payUrlOn(pay: { url: string; source: 'stripe' | 'rep' } | null, page: Pick<FollowUpPage, 'second' | 'offered'>): string | null {
  return pay && !page.second && !(pay.source === 'rep' && page.offered) ? pay.url : null
}
