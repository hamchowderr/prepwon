import { describe, expect, it } from 'vitest'
import { type CallState, newCall, type Offer, payoff, payoffText, prospectView, repView, type SaidFunnel } from '../src/index.ts'

const n = (value: number) => ({ value, quote: 'q', at: 0 })
const fix = { lever: 'conv', price: 3000, monthly: 250 } as const
const said = { sale: 1000, margin: 0.5 }
/** 100 enquiries a month, 60 heard back, a quarter of those buy. */
const busy: SaidFunnel = { enquiries: { ...n(100), per: 'month' }, reached: n(0.6), closed: n(0.25) }
/** Four enquiries a month. */
const small: SaidFunnel = { ...busy, enquiries: { ...n(4), per: 'month' } }

describe('enough work to pay for a fix', () => {
  it('shows a business that clears the price', () => {
    const p = payoff(fix, said, busy)!
    // 6,000 in the first year, 500 a month, 500 kept from each customer.
    expect(p.needed).toBeCloseTo(1)
    expect(p.lost).toBeCloseTo(40)
    expect(p.buyers).toBeCloseTo(10)
    expect(payoffText(p)).toEqual({
      needed: 'Its first year is covered by 1 more customer a month.',
      lost: 'About 40 enquiries a month are lost now. At their own rates, 10 of those would have bought.',
    })
  })

  it('shows one that cannot, without saying so', () => {
    const p = payoff(fix, { sale: 200, margin: 0.5 }, small)!
    expect(p.buyers).toBeLessThan(p.needed)
    expect(payoffText(p)).toEqual({
      needed: 'Its first year is covered by 5 more customers a month.',
      lost: 'About 2 enquiries a month are lost now. At their own rates, less than 1 of those would have bought.',
    })
  })

  it('counts repeat purchases once they say how often customers buy', () => {
    expect(payoff(fix, { ...said, tx: 4 }, busy)!.needed).toBeCloseTo(0.25)
  })

  it('shows a business that loses no enquiry', () => {
    expect(payoffText(payoff(fix, said, { ...busy, reached: n(1) })!).lost).toBe('Less than 1 enquiry a month is lost now.')
  })

  it('shows nothing until every number is said', () => {
    for (const key of ['sale', 'margin'] as const) expect(payoff(fix, { ...said, [key]: undefined }, busy)).toBeNull()
    for (const key of ['enquiries', 'reached', 'closed'] as const) expect(payoff(fix, said, { ...busy, [key]: undefined })).toBeNull()
    const daily: SaidFunnel = { ...busy, enquiries: { ...n(5), per: 'day' } }
    expect(payoff(fix, said, daily)).toBeNull()
    expect(payoff(fix, said, { ...daily, workdays: n(6) })).not.toBeNull()
  })

  it('shows nothing for a fix with no price, or one that brings no new customers', () => {
    expect(payoff({ lever: 'conv', price: null }, said, busy)).toBeNull()
    for (const lever of ['margin', 'tx', 'sale'] as const) expect(payoff({ ...fix, lever }, said, busy)).toBeNull()
  })

  it('is on the rep\'s screen beside the price, never from estimates, and never on the prospect\'s', () => {
    const offers: Offer[] = [{ id: 'a', name: 'Text Back', ...fix, value: () => 1000 }]
    const estimates = { leads: 1200, conv: 0.2, tx: 1, sale: 1000, margin: 0.5 }
    const call: CallState = { ...newCall(), showMath: true, funnel: busy, said: { sale: n(1000) } }
    expect(repView(call, offers, estimates).offers[0]).toMatchObject({ payoff: null })
    const all = { ...call, said: { sale: n(1000), margin: n(0.5) } }
    expect(repView(all, offers, estimates).offers[0]!.payoff!.needed).toBeCloseTo(1)
    expect(JSON.stringify(prospectView(all))).not.toMatch(/payoff|needed|buyers/)
  })
})
