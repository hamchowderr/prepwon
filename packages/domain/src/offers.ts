import { type FixStage, fixStage } from './fix-rank.ts'
import { FUNNEL_STAGES } from './funnel.ts'
import { hasBase, LEVERS, valuesWithEstimates, type Lever, type Values } from './levers.ts'

export type Signals = Record<string, number | undefined>

/** Filled by callers from their own organisation data; the package holds none. */
export type Offer = {
  id: string
  name: string
  lever: Lever
  /** The part of the business it works on. */
  stage?: FixStage | null
  /** Paid once. Null when it is only charged monthly. */
  price: number | null
  /** Paid every month. */
  monthly?: number | null
  /** A question that firms up the value, when it depends on a number not yet heard. */
  needs?: (signals: Signals) => string | undefined
  /** Extra profit a year. */
  value: (values: Values, signals: Signals) => number
}

export type Fit = 'strong' | 'possible' | 'ask'

export type RankedOffer = {
  offer: Offer
  ask?: string
  value: number
  fit: Fit
  /** True when the value rests on an estimate, not only numbers they said. */
  estimated: boolean
  /** True when `value` is what the manual work costs today, not what the fix adds. */
  fromWork: boolean
  /** Days until extra profit, after the monthly price, covers the one-time price; null when it never does or nothing is paid once. */
  paybackDays: number | null
}

export type RankInput = {
  offers: Offer[]
  said: Partial<Values>
  estimates: Values
  /** The confirmed weakest lever, if any. */
  leak?: Lever | null
  signals?: Signals
  /** What manual work costs them a year, once they said every part. Fixes on the margin lever are weighed on it. */
  work?: number | null
}

/** Whether every number the formula uses came from the owner: the five levers, and the existing customers when they count. */
export function numbersSaid(said: Partial<Values>, used: Partial<Values>): boolean {
  return LEVERS.every((l) => said[l] !== undefined) && (!hasBase(used) || hasBase(said))
}

/** Offers ordered by fit (the confirmed leak first), then by what they are worth a year. One whose stage nobody can say comes after the rest of its fit. */
export function rankOffers({ offers, said, estimates, leak = null, signals = {}, work = null }: RankInput): RankedOffer[] {
  const v = valuesWithEstimates(said, estimates)
  const allSaid = numbersSaid(said, v)
  // A fix that keeps customers waits for how many there are, not for its lever.
  const heard = (o: Offer) => (o.stage === 'stay' && hasBase(v) ? said.existing !== undefined : said[o.lever] !== undefined)
  // A fix on a funnel stage rests on the industry's shares until they say their own, and past customers are always counted for them.
  const usualStage = ({ stage }: Offer) => stage === 'database' || FUNNEL_STAGES.some((s) => s === stage && signals[s] === undefined)
  const order: Record<Fit, number> = { strong: 0, possible: 1, ask: 2 }
  return offers
    .map((offer): RankedOffer => {
      const fromWork = work !== null && offer.lever === 'margin'
      const ask = offer.needs?.(signals)
      // A confirmed leak is a strong fit even before its number is said; anything else waits for its number.
      const fit: Fit = ask ? 'ask' : leak === offer.lever ? 'strong' : !fromWork && !heard(offer) ? 'ask' : 'possible'
      const value = fromWork ? work : offer.value(v, signals)
      const left = value - 12 * (offer.monthly ?? 0)
      return {
        offer,
        ask,
        value,
        fit,
        estimated: (!fromWork && (!allSaid || usualStage(offer))) || !!ask,
        fromWork,
        // No fix saves all of the work, so its cost says nothing on when a price is paid back.
        paybackDays: !fromWork && offer.price !== null && left > 0 ? Math.max(1, Math.round((offer.price / left) * 365)) : null,
      }
    })
    .sort((a, b) => order[a.fit] - order[b.fit] || Number(!fixStage(a.offer)) - Number(!fixStage(b.offer)) || b.value - a.value)
}

/** What fixing each lever's first offer adds a year; `gain` is null when no offer targets the lever. */
export function leverBoard({ offers, said, estimates, leak = null, signals = {} }: RankInput) {
  const v = valuesWithEstimates(said, estimates)
  return LEVERS.map((lever) => {
    const offer = offers.find((o) => o.lever === lever)
    return {
      lever,
      value: v[lever],
      said: said[lever] !== undefined,
      weakest: leak === lever,
      gain: offer ? offer.value(v, signals) : null,
    }
  })
}
