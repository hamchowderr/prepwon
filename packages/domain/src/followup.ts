/**
 * The follow-up page a prospect gets after the call: a few short sections and
 * the price of each chosen service. A model writes the words; code fills every
 * price from the org's own services and strips any amount from the words.
 * Browser-safe: no Node imports.
 */

export const SECTION_KINDS = ['goal', 'gap', 'plan', 'next'] as const
export type SectionKind = (typeof SECTION_KINDS)[number]

export const SECTION_HEADINGS: Record<SectionKind, string> = {
  goal: 'What You Want',
  gap: 'Where It Slips Today',
  plan: 'What We Will Build',
  next: 'Next Step',
}

export type PriceLine = { serviceId: string; name: string; price: number | null }

export type FollowUpPage = {
  version: 1
  headline: string
  intro: string
  sections: { kind: SectionKind; heading: string; body: string }[]
  lines: PriceLine[]
  /** Sum of the priced lines; null when no line has a price. */
  total: number | null
  /** Who the page is from and to. */
  from: string
  to: { name: string; company: string }
}

/** The org's services by id, as priced in its own database. */
export type PricedService = { id: string; name: string; price: number | null }

/** The chosen services' lines, priced from the org's services. Unknown and repeated ids are dropped. */
export function priceLines(serviceIds: string[], services: PricedService[]): { lines: PriceLine[]; total: number | null } {
  const byId = new Map(services.map((s) => [s.id, s]))
  const seen = new Set<string>()
  const lines: PriceLine[] = []
  for (const id of serviceIds) {
    const s = byId.get(id)
    if (!s || seen.has(id)) continue
    seen.add(id)
    lines.push({ serviceId: s.id, name: s.name, price: s.price })
  }
  const priced = lines.filter((l) => l.price !== null)
  return { lines, total: priced.length ? priced.reduce((n, l) => n + (l.price ?? 0), 0) : null }
}

const AMOUNT = /[$€£¥]\s?\d|\d[\d,.]*\s?(k|dollars?|usd)\b/i

/** Drops each sentence that states an amount of money: prices come only from the price lines. */
export function withoutAmounts(text: string): string {
  return (text.match(/[^.!?]+[.!?]*\s*/g) ?? [])
    .filter((s) => !AMOUNT.test(s))
    .join('')
    .trim()
}
