import { describe, expect, it } from 'vitest'
import { customersFromRevenue, type Figure, FUNNEL_FIGURES, FUNNEL_STAGES, type FunnelNumbers, funnelNumbersFor, needsRecheck, PLAYBOOK_TEMPLATES, revenueFromStaff } from '../src/index.ts'

const FIELDS = ['purchasesPerYear', 'yearsKept', 'costPerLead', 'costToWin', 'marketingShare', 'revenuePerEmployee'] as const
/** Every figure a playbook has, for all its kinds together and each on its own. */
const views = PLAYBOOK_TEMPLATES.flatMap((p) => [null, ...(p.variants ?? []).map((v) => v.id)].map((kind) => [`${p.id} ${kind ?? 'all'}`, funnelNumbersFor(p.id, kind)!] as const))
const values = (n: FunnelNumbers): Record<string, Figure | null> => ({
  ...n.rates,
  ...Object.fromEntries(n.sales.map((s) => [s.name, s])),
  ...Object.fromEntries(FIELDS.map((f) => [f, n[f]])),
  cold: n.listResponse.cold,
  warm: n.listResponse.warm,
})
const SHARES = [...FUNNEL_STAGES, 'costToWin', 'marketingShare', 'cold', 'warm'] as string[]

describe('funnel figures', () => {
  it('cover every industry in the library, and no other', () => {
    expect(Object.keys(FUNNEL_FIGURES).sort()).toEqual(PLAYBOOK_TEMPLATES.map((p) => p.id).sort())
  })

  it.each(views)('%s: every field is a sourced range or says nobody publishes it', (_name, numbers) => {
    for (const [name, f] of Object.entries(values(numbers))) {
      // Null, never a missing field: a gap has to be chosen.
      expect(f, name).not.toBeUndefined()
      if (!f) continue
      expect(f.low, name).toBeGreaterThan(0)
      expect(f.high, name).toBeGreaterThanOrEqual(f.low)
      if (SHARES.includes(name)) expect(f.high, name).toBeLessThan(1)
      expect(f.who.length, name).toBeGreaterThan(5)
      expect(f.sources.length, name).toBeGreaterThan(0)
      for (const s of f.sources) {
        expect(s.url, name).toMatch(/^https:\/\/[^/]+\/.+/)
        expect(s.publisher).not.toBe('')
        expect(s.year).toBeGreaterThanOrEqual(2012)
        expect(s.year).toBeLessThanOrEqual(2026)
        expect(typeof s.vendor).toBe('boolean')
      }
    }
  })

  it.each(['roofing', 'hvac', 'plumbing', 'pest', 'moving', 'cleaning', 'contractor'])('%s has a sale value for at least two kinds of work', (id) => {
    expect(new Set(funnelNumbersFor(id, null)!.sales.map((s) => s.name)).size).toBeGreaterThanOrEqual(2)
  })

  it('name only kinds the playbook has', () => {
    for (const [id, f] of Object.entries(FUNNEL_FIGURES)) {
      const kinds = PLAYBOOK_TEMPLATES.find((p) => p.id === id)!.variants?.map((v) => v.id) ?? []
      for (const k of [...Object.keys(f.kinds ?? {}), ...f.sales.flatMap((s) => s.kind ?? [])]) expect(kinds, id).toContain(k)
    }
  })
})

describe('funnelNumbersFor', () => {
  it('uses the kind’s own figures over the industry’s, and only its sales', () => {
    const install = funnelNumbersFor('hvac', 'install')!
    expect(install.rates.closed?.low).toBe(0.45)
    expect(install.rates.booked?.low).toBe(0.38)
    expect(install.sales.map((s) => s.name)).toEqual(['New AC', 'New Furnace'])
    expect(funnelNumbersFor('hvac', null)!.rates.closed).toBeNull()
  })
  it('says what each rate is a share of', () => {
    expect(funnelNumbersFor('moving', null)!.rates.closed?.from).toBe('enquiry')
    expect(funnelNumbersFor('dental', null)!.rates.closed?.from).toBe('showed')
  })
  it('is null outside the library', () => {
    expect(funnelNumbersFor('nothing', null)).toBeNull()
  })
})

describe('needsRecheck', () => {
  const from = (...years: number[]): Figure => ({ low: 1, high: 1, who: 'anyone', sources: years.map((year) => ({ url: 'https://example.com/a', publisher: 'A', year, vendor: false })) })
  it('is due once any page is more than three years old', () => {
    expect(needsRecheck(from(2023), 2026)).toBe(false)
    expect(needsRecheck(from(2022), 2026)).toBe(true)
    expect(needsRecheck(from(2026, 2012), 2026)).toBe(true)
  })
})

describe('estimates for one business', () => {
  it('turns staff into yearly sales', () => {
    expect(revenueFromStaff(funnelNumbersFor('roofing', null)!, { low: 10, high: 12 })).toEqual({ low: 2_990_000, high: 4_128_000 })
    expect(revenueFromStaff(funnelNumbersFor('online', null)!, { low: 10, high: 12 })).toBeNull()
  })
  it('turns yearly sales into customers, widest at both ends', () => {
    expect(customersFromRevenue({ low: 100_000, high: 200_000 }, { low: 100, high: 200 }, { low: 1, high: 2 })).toEqual({ low: 250, high: 2000 })
    expect(customersFromRevenue({ low: 1, high: 1 }, { low: 0, high: 5 }, { low: 1, high: 1 })).toBeNull()
  })
})
