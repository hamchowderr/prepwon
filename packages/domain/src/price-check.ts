/**
 * How the plan sounds to the owner, asked once a fix is agreed and before the
 * price is said, while there is still time to answer a doubt. The questions are
 * fixed text: a model only reports the words, and code keeps the ones really
 * said. Browser-safe.
 */
import type { Line } from './call.ts'
import { wasSaid } from './capacity.ts'
import type { OwnerWords } from './example.ts'

export const PLAN_SCORE = {
  name: 'Check Before The Price',
  ask: 'Before we get to the price, how does this plan sound to you, out of 10?',
  why: 'They agreed on the fix. A doubt that comes out now can still be answered.',
}

export const PLAN_MISSING = {
  name: 'Check Before The Price',
  ask: 'What is missing to make it a 10?',
  why: 'What they name is what to settle before the price.',
}

export type PriceCheck = {
  /** The owner agreeing on what to fix. */
  fix?: OwnerWords | null
  /** The rep saying what it costs. */
  price?: OwnerWords | null
  /** How the plan sounds to the owner, out of 10. */
  rating?: (OwnerWords & { score: number }) | null
  /** What would make it a 10. */
  missing?: OwnerWords | null
}

/** What a model heard, before its words are checked. */
export type HeardPriceCheck = { fix?: string | null; price?: string | null; rating?: { score: number; quote: string } | null; missing?: string | null }

/** The four parts after new lines. The price counts only in the rep's words and the rest only in the owner's; the newest answer stands. */
export function heardPriceCheck(have: PriceCheck, x: HeardPriceCheck, lines: Line[], at: number): Required<PriceCheck> {
  const said = (quote: string | null | undefined, rep: boolean) => (quote && wasSaid(quote, lines.filter((l) => l.rep === rep).map((l) => l.text)) ? { quote, at } : null)
  const score = x.rating?.score ?? -1
  const rated = score >= 0 && score <= 10 ? said(x.rating!.quote, false) : null
  return {
    fix: have.fix ?? said(x.fix, false),
    price: have.price ?? said(x.price, true),
    rating: rated ? { ...rated, score } : (have.rating ?? null),
    missing: said(x.missing, false) ?? have.missing ?? null,
  }
}

/** The part of the check to ask now. Null before a fix is agreed, once the price is said, and once it is answered. */
export function priceCheck({ fix, price, rating, missing }: PriceCheck): typeof PLAN_SCORE | null {
  if (!fix || price || missing) return null
  if (!rating) return PLAN_SCORE
  return rating.score < 10 ? PLAN_MISSING : null
}
