import { type FixStage, hasBase, LEVERS, valuesWithEstimates, type Lever, type Values } from './levers.ts'

export type Signals = Record<string, number | undefined>

/** Filled by callers from their own organisation data; the package holds none. */
export type Offer = {
  id: string
  name: string
  lever: Lever
  /** 'stay' when the fix keeps existing customers. */
  stage?: FixStage | null
  price: number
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
  /** Days until extra profit covers the price; null when the value is zero or less. */
  paybackDays: number | null
}

export type RankInput = {
  offers: Offer[]
  said: Partial<Values>
  estimates: Values
  /** The confirmed weakest lever, if any. */
  leak?: Lever | null
  signals?: Signals
}

/** Whether every number the formula uses came from the owner: the five levers, and the existing customers when they count. */
export function numbersSaid(said: Partial<Values>, used: Partial<Values>): boolean {
  return LEVERS.every((l) => said[l] !== undefined) && (!hasBase(used) || hasBase(said))
}

/** Offers ordered by fit (the confirmed leak first), then by what they are worth a year. */
export function rankOffers({ offers, said, estimates, leak = null, signals = {} }: RankInput): RankedOffer[] {
  const v = valuesWithEstimates(said, estimates)
  const allSaid = numbersSaid(said, v)
  // A fix that keeps customers waits for how many there are, not for its lever.
  const heard = (o: Offer) => (o.stage === 'stay' && hasBase(v) ? said.existing !== undefined : said[o.lever] !== undefined)
  const order: Record<Fit, number> = { strong: 0, possible: 1, ask: 2 }
  return offers
    .map((offer): RankedOffer => {
      const ask = offer.needs?.(signals)
      // A confirmed leak is a strong fit even before its number is said; anything else waits for its number.
      const fit: Fit = ask ? 'ask' : leak === offer.lever ? 'strong' : !heard(offer) ? 'ask' : 'possible'
      const value = offer.value(v, signals)
      return {
        offer,
        ask,
        value,
        fit,
        estimated: !allSaid || !!ask,
        paybackDays: value > 0 ? Math.max(1, Math.round((offer.price / value) * 365)) : null,
      }
    })
    .sort((a, b) => order[a.fit] - order[b.fit] || b.value - a.value)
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
