/**
 * A paid trial of a service: its own price and length, what counts as working
 * and what happens afterwards, all typed by the org.
 * Browser-safe: no Node imports.
 */

import type { PricedService } from './followup.ts'
import { amountsText } from './followup.ts'
import { money } from './format.ts'

export type Trial = {
  /** Paid once, in place of the service's own prices; 0 is a free trial. */
  price: number
  days: number
  /** What counts as working. */
  works: string
  /** What happens when it ends. */
  after: string
}

/** A trial's price and length in a few words. */
export const trialText = ({ price, days }: Pick<Trial, 'price' | 'days'>) => `${price === 0 ? 'Free' : money(price)} For ${days} ${days === 1 ? 'Day' : 'Days'}`

/** What a line costs now: its trial while it has one, or its own prices. `none` when it has neither. */
export const lineText = (line: Pick<PricedService, 'price' | 'monthly' | 'trial'>, none: string) => (line.trial ? trialText(line.trial) : amountsText(line, none))
