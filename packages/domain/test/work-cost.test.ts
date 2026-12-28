import { describe, expect, it } from 'vitest'
import { addWork, applyExtraction, type Extraction, newCall, type Offer, prospectView, rankOffers, repView, type SaidWork, workCost } from '../src/index.ts'

const n = (value: number) => ({ value, quote: 'q', at: 0 })
const two: SaidWork = { people: n(2), hours: n(10), hourly: n(30) }

describe('workCost', () => {
  it('adds up the parts they said for every period', () => {
    expect(workCost(two)).toEqual({ hours: 20, cost: { week: 600, month: 2600, year: 31_200, threeYears: 93_600 } })
    const all = workCost({ ...two, rework: n(4), tools: { ...n(260), per: 'month' } })!
    expect(all.hours).toBe(24)
    expect(all.cost.week).toBeCloseTo(24 * 30 + 60)
  })

  it('has no total while the people, the hours or the hourly cost is missing', () => {
    for (const k of ['people', 'hours', 'hourly'] as const) expect(workCost({ ...two, [k]: undefined })).toBeNull()
    expect(workCost({ tools: { ...n(200), per: 'month' }, rework: n(3) })).toBeNull()
  })

  it('never counts the same hours twice', () => {
    const together = addWork(two, 'teamHours', n(25), null)
    expect(together).not.toHaveProperty('hours')
    expect(workCost(together)!.hours).toBe(25)
    expect(workCost(addWork(together, 'hours', n(8), null))!.hours).toBe(16)
  })

  it('leaves out tools with no period', () => {
    expect(addWork(two, 'tools', n(200), null)).toBe(two)
    expect(addWork(two, 'tools', n(200), 'month').tools).toMatchObject({ value: 200, per: 'month' })
  })
})

describe('on the call', () => {
  const s = { ...newCall(), showMath: true, transcript: [{ speaker: 'Dana', text: 'Two people do it, ten hours a week each.', at: 0, rep: false }, { speaker: 'Sam', text: 'At thirty dollars an hour?', at: 5, rep: true }] }
  const heard = (numbers: Extraction['numbers']): Extraction => ({ numbers, checks: [], goal: null, gap: null, moneyQuestion: null, pushbacks: [], step: 2, askNext: { question: '', reason: '', alternates: [] } })
  const parts: Extraction['numbers'] = [{ lever: 'people', value: 2, quote: 'two people' }, { lever: 'hours', value: 10, quote: 'ten hours a week each' }, { lever: 'hourly', value: 30, quote: 'thirty dollars an hour' }]

  it('takes no part only the rep said, and shows the prospect nothing until there is a total', () => {
    const after = applyExtraction(s, heard(parts), 2)
    expect(Object.keys(after.work!)).toEqual(['people', 'hours'])
    expect(repView(after, [], null).work).toMatchObject({ total: null, price: null })
    expect(prospectView(after).work).toBeNull()
  })

  it('ranks the fixes for manual work on its cost, even before the five numbers', () => {
    const offer = (id: string, lever: Offer['lever']): Offer => ({ id, name: id, lever, price: 1000, value: () => 5 })
    const v = repView({ ...s, work: two }, [offer('a', 'conv'), offer('b', 'margin')], null)
    expect(v.offers).toMatchObject([{ offer: { id: 'b' }, value: 31_200, fromWork: true, fit: 'possible', paybackDays: null }])
    const five = { leads: 1, conv: 1, tx: 1, sale: 1, margin: 1 }
    const said = { conv: 0.2 }
    expect(rankOffers({ offers: [offer('a', 'conv'), offer('b', 'margin')], said, estimates: five, work: 31_200 }).map((o) => o.offer.id)).toEqual(['b', 'a'])
    expect(rankOffers({ offers: [offer('a', 'conv'), offer('b', 'margin')], said, estimates: five }).map((o) => [o.offer.id, o.fit])).toEqual([['a', 'possible'], ['b', 'ask']])
  })
})
