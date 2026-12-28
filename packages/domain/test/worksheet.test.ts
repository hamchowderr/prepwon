import { describe, expect, it } from 'vitest'
import { funnelNumbersFor, PLAYBOOK_TEMPLATES, type Problem, rangeText, stageFor, stageOfProblems, usualText, weakestStage, worksheet, worthText, WORKSHEET_KEYS } from '../src/index.ts'

const problem = (p: Partial<Problem>): Problem => ({ lever: 'conv', stage: null, problem: '', quote: '', source: '', ask: '', basis: 'business', ...p })
const kinds = PLAYBOOK_TEMPLATES.flatMap((p) => [null, ...(p.variants ?? []).map((v) => v.id)].map((kind) => [`${p.id} ${kind ?? 'all'}`, p.id, kind] as const))
const rowOf = (w: ReturnType<typeof worksheet>, key: string) => w.rows.find((r) => r.key === key)!

describe('stageFor', () => {
  it('keeps a stage only when it fits the lever', () => {
    expect(stageFor('conv', 'closed')).toBe('closed')
    expect(stageFor('leads', 'reached')).toBe('reached')
    expect(stageFor('conv', 'stay')).toBeNull()
  })
  it('gives a lever with one stage of its own that stage', () => {
    expect(stageFor('tx', 'closed')).toBe('stay')
    expect(stageFor('sale', undefined)).toBe('sale')
    expect(stageFor('leads', null)).toBe('enquiries')
  })
})

describe('stageOfProblems', () => {
  it('follows what most of this business’s own problems point to', () => {
    expect(stageOfProblems([problem({ stage: 'reached' }), problem({ stage: 'closed' }), problem({ stage: 'closed' })])).toBe('closed')
    expect(stageOfProblems([problem({ stage: 'reached', basis: 'industry' }), problem({ stage: 'reached', basis: 'industry' }), problem({ stage: 'showed' })])).toBe('showed')
  })
  it('takes the earlier stage on a tie, and none when no problem has one', () => {
    expect(stageOfProblems([problem({ stage: 'closed' }), problem({ stage: 'booked' })])).toBe('booked')
    expect(stageOfProblems([problem({ stage: null })])).toBeNull()
    expect(stageOfProblems([])).toBeNull()
  })
})

describe('weakestStage', () => {
  it('compares each stage with the one before, not with all enquiries', () => {
    // 38% of all enquiries book, which is 68% of the 56% who get an answer.
    expect(weakestStage(funnelNumbersFor('hvac', 'service')!)).toBe('reached')
    expect(weakestStage(funnelNumbersFor('hvac', 'install')!)).toBe('closed')
    expect(weakestStage(funnelNumbersFor('online', null)!)).toBeNull()
  })
})

describe('worksheet', () => {
  it.each(kinds)('%s: every row has a question, and every number says where it comes from', (_name, playbookId, kind) => {
    const w = worksheet({ playbookId, kind })
    expect(w.rows.map((r) => r.key)).toEqual(WORKSHEET_KEYS)
    for (const r of w.rows) expect(r.question).toMatch(/\?$/)
    for (const e of [...w.rows.map((r) => r.usual), w.enquiryValue, w.customerValue]) {
      if (!e) continue
      expect(e.high).toBeGreaterThanOrEqual(e.low)
      expect(e.low).toBeGreaterThan(0)
      if (e.basis === 'library') expect(e.sources.length).toBeGreaterThan(0)
    }
  })

  it('values an enquiry on the published stages: 38% book, 45% of those buy, at $16,500', () => {
    const { enquiryValue } = worksheet({ playbookId: 'hvac', kind: 'install' })
    expect(enquiryValue!.low).toBeCloseTo(0.38 * 0.45 * 16500)
    expect(enquiryValue).toMatchObject({ basis: 'library' })
  })

  it('values a customer for the years they stay, or the first year when nobody publishes it', () => {
    const pest = worksheet({ playbookId: 'pest', kind: null }).customerValue!
    expect(pest.low).toBeCloseTo((171 * 3) / (1 - 0.805))
    expect(pest.firstYear).toBe(false)
    // A home sells once in many years, and that one sale still counts.
    expect(worksheet({ playbookId: 'realestate', kind: null }).customerValue).toMatchObject({ low: 10000, firstYear: true })
  })

  it('puts the org’s own number before the published one', () => {
    const own = PLAYBOOK_TEMPLATES.find((p) => p.id === 'roofing')!
    const w = worksheet({ playbookId: 'roofing', kind: null, values: { ...own.values, sale: 20000, conv: 0.5 }, sources: own.sources })
    expect(rowOf(w, 'sale').usual).toMatchObject({ low: 20000, high: 20000, basis: 'playbook' })
    expect(w.enquiryValue).toMatchObject({ low: 10000, basis: 'playbook' })
    expect(rowOf(worksheet({ playbookId: 'roofing', kind: null }), 'sale').usual).toMatchObject({ low: 7500, high: 14000, basis: 'library' })
  })

  it('works for a playbook of the org’s own, and with nothing known at all', () => {
    const w = worksheet({ playbookId: null, kind: null, values: { leads: 100, conv: 0.2, tx: 1, sale: 500, margin: null } })
    expect(w.enquiryValue).toMatchObject({ low: 100, basis: 'playbook' })
    expect(rowOf(w, 'reached').usual).toBeNull()
    expect(worksheet({ playbookId: null, kind: null })).toMatchObject({ enquiryValue: null, customerValue: null })
  })

  it('shows the ads and reviews that were measured beside the enquiries, and what an enquiry costs only when they pay for ads', () => {
    const rating = { field: 'rating', value: '4.6 from 212 reviews, rising', source: null }
    const seen = (facts: Parameters<typeof worksheet>[0]['facts']) => rowOf(worksheet({ playbookId: 'roofing', kind: null, facts }), 'leads').seen?.map((s) => s.text)
    expect(seen([rating])).toEqual(['4.6 from 212 reviews, rising'])
    expect(seen([{ field: 'google_ads', value: ['12 ads', 'Search'], source: null }, rating])).toEqual(['12 ads, Search', expect.stringContaining('$66 to $228'), '4.6 from 212 reviews, rising'])
    expect(seen([])).toBeUndefined()
  })
})

describe('rangeText', () => {
  it('reads as an estimate: enquiries by the month, no false detail', () => {
    expect(rangeText('leads', { low: 1080, high: 1080 })).toBe('90 a month')
    // A published price reads as its page has it; a value worked out from estimates is rounded.
    expect(rangeText('sale', { low: 16525, high: 16525 })).toBe('$16,525')
    expect(worthText({ low: 1676.4, high: 3192.7 })).toBe('$1,680 to $3,190')
    expect(usualText({ key: 'booked', usual: { low: 0.38, high: 0.38, basis: 'library', sources: [] }, ofAll: true })).toBe('38% of all enquiries')
  })
})
