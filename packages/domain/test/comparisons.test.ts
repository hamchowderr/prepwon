import { describe, expect, it } from 'vitest'
import { COMPARISONS, comparisonsFor, matchIndustry, PLAYBOOK_TEMPLATES, standing } from '../src/index.ts'

const all = Object.entries(COMPARISONS).flatMap(([playbook, list]) => list.map((c) => [`${playbook} ${c.id}`, playbook, c] as const))

describe('comparisons', () => {
  it.each(all)('%s names its source page, the year and who was measured', (_name, playbook, c) => {
    expect(() => new URL(c.source)).not.toThrow()
    expect(c.source).toMatch(/^https:\/\/[^/]+\/.+/)
    expect(c.year).toBeGreaterThanOrEqual(2015)
    expect(c.year).toBeLessThanOrEqual(2026)
    expect(c.who.length).toBeGreaterThan(5)
    expect(c.ask).toMatch(/\?$/)
    for (const n of [c.usual, ...(c.top === null ? [] : [c.top])]) {
      expect(n).toBeGreaterThan(0)
      expect(n).toBeLessThan(1)
    }
    if (c.top !== null) expect(c.top > c.usual).toBe(c.better === 'higher')
    const template = PLAYBOOK_TEMPLATES.find((p) => p.id === playbook)
    expect(template).toBeDefined()
    for (const k of c.kinds ?? []) expect(template!.variants?.map((v) => v.id)).toContain(k)
  })

  it('uses each id once in an industry', () => {
    for (const list of Object.values(COMPARISONS)) expect(new Set(list.map((c) => c.id)).size).toBe(list.length)
  })

  it('agrees with the playbook where both hold the same published number', () => {
    expect(COMPARISONS.pest![0]!.usual).toBe(PLAYBOOK_TEMPLATES.find((p) => p.id === 'pest')!.values.stay)
  })
})

describe('comparisonsFor', () => {
  it('leaves out what fits another kind, or a kind that is not known', () => {
    expect(comparisonsFor('hvac', 'install').map((c) => c.id)).toEqual(['calls-booked', 'installs-closed'])
    expect(comparisonsFor('hvac', null).map((c) => c.id)).toEqual(['calls-booked'])
    expect(comparisonsFor('law', 'estate').map((c) => c.usual)).toEqual([0.27])
    expect(comparisonsFor('law', null)).toEqual([])
  })
  it('is empty for an industry with no published number', () => {
    expect(comparisonsFor('roofing', 'retail')).toEqual([])
    expect(comparisonsFor('nothing', null)).toEqual([])
  })
  it('comes with a matched industry, so a report and a page read the same ones', () => {
    expect(matchIndustry('dental practice')?.comparisons.map((c) => c.id)).toEqual(['rebooked', 'callers-booked', 'treatment-accepted'])
    expect(matchIndustry('roofing')?.comparisons).toEqual([])
  })
})

describe('standing', () => {
  it('calls anything within three points the same', () => {
    expect(standing(0.75, { usual: 0.76, better: 'higher' })).toBe('usual')
    expect(standing(0.6, { usual: 0.571, better: 'higher' })).toBe('usual')
    expect(standing(0.6, { usual: 0.57, better: 'higher' })).toBe('ahead')
    expect(standing(0.5, { usual: 0.76, better: 'higher' })).toBe('behind')
  })
  it('turns round when lower is better', () => {
    expect(standing(0.2, { usual: 0.104, better: 'lower' })).toBe('behind')
    expect(standing(0.02, { usual: 0.104, better: 'lower' })).toBe('ahead')
  })
})
