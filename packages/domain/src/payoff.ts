/**
 * Whether a business has enough work to pay for a fix, for the rep to weigh:
 * how many more customers a month cover its price, next to how many enquiries
 * are lost now. Only from numbers the owner said, and with no verdict.
 * Browser-safe.
 */
import { funnelGap, type SaidFunnel, waitingCost } from './call-funnel.ts'
import type { Values } from './levers.ts'
import type { Offer } from './offers.ts'

export type Payoff = {
  /** More customers a month that cover the first year of the fix. */
  needed: number
  /** Enquiries a month that drop out where the most customers are lost. */
  lost: number
  /** How many of those would have bought, at the owner's own rates. */
  buyers: number
}

/**
 * Null until they said their average sale, what they keep of it, their
 * enquiries, how many they get back to and how many buy, and for a daily count
 * the days they are open. Null too for a fix that brings no new customers.
 */
export function payoff(offer: Pick<Offer, 'lever' | 'price' | 'monthly'>, said: Partial<Values>, f: SaidFunnel): Payoff | null {
  if (offer.lever !== 'leads' && offer.lever !== 'conv') return null
  const cost = (offer.price ?? 0) + 12 * (offer.monthly ?? 0)
  // What one more customer leaves them in a year.
  const each = (said.sale ?? 0) * (said.margin ?? 0) * (said.tx ?? 1)
  if (!(cost > 0) || !(each > 0) || (f.enquiries?.per === 'day' && !f.workdays)) return null
  const gap = funnelGap(f, said.sale!)
  if (!gap) return null
  return { needed: cost / 12 / each, lost: gap.lost.month, buyers: (waitingCost(f, said.sale!)?.amount.month ?? 0) / said.sale! }
}

/** Drops the last digits a division leaves, so exactly 1 stays 1. */
const tidy = (n: number) => Math.round(n * 1e6) / 1e6
const count = (n: number, whole: number) => (n < 1 ? 'less than 1' : whole.toLocaleString('en-US'))

/** The two lines the rep reads beside the price. Rounded so a fix never looks easier to cover than it is. */
export function payoffText(p: Payoff): { needed: string; lost: string } {
  const [needed, buyers] = [tidy(p.needed), tidy(p.buyers)]
  const need = Math.ceil(needed)
  const gone = Math.round(p.lost)
  return {
    needed: `Its first year is covered by ${count(needed, need)} more ${need <= 1 ? 'customer' : 'customers'} a month.`,
    lost: gone < 1 ? 'Less than 1 enquiry a month is lost now.' : `About ${gone.toLocaleString('en-US')} ${gone === 1 ? 'enquiry' : 'enquiries'} a month ${gone === 1 ? 'is' : 'are'} lost now. At their own rates, ${count(buyers, Math.floor(buyers))} of those would have bought.`,
  }
}
