import { describe, expect, it } from 'vitest'
import { calc, fixGain, keepGain, liftGain, type Offer, rankOffers, stayFromMonthlyLoss, type Values, weakestLever } from '../src/index.ts'

/** A gym with members paying monthly and no new enquiries. */
const gym: Values = { leads: 0, conv: 0.2, tx: 12, sale: 158.54, margin: 0.5, existing: 129, stay: 1 }
const five: Values = { leads: 100, conv: 0.5, tx: 2, sale: 200, margin: 0.25 }

describe('existing customers in the formula', () => {
  it('counts 129 members at $158.54 a month with nobody leaving as $245,420 a year', () => {
    expect(Math.round(calc(gym).revenue)).toBe(245_420)
  })
  it('counts those who leave for half the year, and adds new customers', () => {
    expect(calc({ ...five, existing: 100, stay: 0.8 })).toEqual({ customers: 140, revenue: 56_000, profit: 14_000 })
    expect(calc({ ...gym, stay: 0 }).revenue).toBeCloseTo(calc(gym).revenue / 2, 6)
  })
  it('raises revenue as the stay rate rises', () => {
    const at = [0, 0.25, 0.5, 0.75, 1].map((stay) => calc({ ...gym, stay }).revenue)
    expect(at).toEqual([...at].sort((a, b) => a - b))
    expect(new Set(at).size).toBe(5)
  })
  it('changes nothing while either number is missing', () => {
    const { existing: _e, stay: _s, ...none } = gym
    for (const v of [none, { ...none, existing: 129 }, { ...none, stay: 0.8 }]) expect(calc(v)).toEqual(calc(none))
    expect(weakestLever({ ...five, stay: 0.8 })).toBe('conv')
  })
  it('turns a monthly loss into a yearly stay rate', () => {
    expect(stayFromMonthlyLoss(0)).toBe(1)
    expect(stayFromMonthlyLoss(1)).toBe(0)
    expect(stayFromMonthlyLoss(0.055)).toBeCloseTo(0.507, 3)
  })
})

describe('a fix that keeps customers', () => {
  const rebooking = { lever: 'tx', stage: 'stay' } as const
  it('is worth the profit from keeping a tenth of those who would have left', () => {
    // 20 of 100 leave; keeping 2 adds half a year each: 1 customer x 2 x $200 x 25%.
    const v = { ...five, existing: 100, stay: 0.8 }
    expect(keepGain(v)).toBeCloseTo(100, 6)
    expect(fixGain(v, rebooking)).toBeCloseTo(100, 6)
    expect(fixGain(v, { lever: 'tx' })).toBeCloseTo(liftGain(v, 'tx'), 6)
  })
  it('adds nothing when nobody leaves or there is nobody yet, and still adds at a zero stay rate', () => {
    expect(keepGain(gym)).toBe(0)
    expect(keepGain({ ...gym, existing: 0, stay: 0.5 })).toBe(0)
    expect(keepGain({ ...gym, stay: 0 })).toBeGreaterThan(0)
  })
  it('falls back to its lever until both numbers are known', () => {
    expect(keepGain(five)).toBeNull()
    expect(fixGain(five, rebooking)).toBe(liftGain(five, 'tx'))
  })
  it('is ranked by the value of the customers kept', () => {
    const offer = (id: string, fix: Pick<Offer, 'lever' | 'stage'>): Offer => ({ id, name: id, price: 100, ...fix, value: (v) => fixGain(v, fix) })
    const offers = [offer('speed', { lever: 'conv', stage: 'reached' }), offer('rebooking', rebooking)]
    const order = (said: Values) => rankOffers({ offers, said, estimates: five }).map((r) => r.offer.id)
    expect(order({ ...five, existing: 100, stay: 0.8 })).toEqual(['speed', 'rebooking'])
    expect(order({ ...five, existing: 2000, stay: 0.5 })).toEqual(['rebooking', 'speed'])
  })
  it('asks how many customers there are before calling the fix possible', () => {
    const [r] = rankOffers({ offers: [{ id: 'r', name: 'r', price: 1, ...rebooking, value: (v) => fixGain(v, rebooking) }], said: { tx: 2 }, estimates: { ...five, existing: 50, stay: 0.8 } })
    expect(r!.fit).toBe('ask')
  })
})
