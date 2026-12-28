import type { Lever } from './levers.ts'
import type { ServiceOption } from './report.ts'

/** A problem the owner confirmed on the call. */
export interface ConfirmedGap {
  lever: Lever
  text: string
}

export interface NextOffer {
  service: ServiceOption
  gap: ConfirmedGap
  /** Every service they have not bought, `service` first. */
  notBought: ServiceOption[]
}

/**
 * The service to offer a client next: one that works on a gap they confirmed
 * and nothing they bought works on. Priced ones first, then the cheapest.
 * Null when no gap is left, or when something they bought is no longer in the
 * library, because then nobody can say which gaps are left.
 */
export function nextOffer(gaps: ConfirmedGap[], bought: { serviceId: string; name: string }[], services: ServiceOption[]): NextOffer | null {
  const name = (s: string) => s.trim().toLowerCase()
  const have = bought.map((b) => services.find((s) => s.id === b.serviceId || name(s.name) === name(b.name)))
  if (!have.length || have.includes(undefined)) return null
  const worked = new Set(have.map((s) => s!.lever))
  const cost = (s: ServiceOption) => (s.price === null && s.monthly == null ? Infinity : (s.price ?? 0) + (s.monthly ?? 0))
  const byCost = [...services].sort((a, b) => cost(a) - cost(b) || a.name.localeCompare(b.name))
  for (const gap of gaps) {
    const service = !worked.has(gap.lever) && byCost.find((s) => s.lever === gap.lever)
    if (service) return { service, gap, notBought: [service, ...byCost.filter((s) => s !== service && !have.includes(s))] }
  }
  return null
}
