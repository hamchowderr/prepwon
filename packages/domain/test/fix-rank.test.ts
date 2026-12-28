import { describe, expect, it } from 'vitest'
import { fixGain, fixStage, funnel, funnelNumbersFor, keepGain, liftGain, newCall, type Offer, rankFixes, rankOffers, repView, SERVICE_TEMPLATES, type Values } from '../src/index.ts'

const of = (id: string) => SERVICE_TEMPLATES.find((s) => s.id === id)!
/** Ten calls a day, six days a week; they get to 30% and one in five of those buys, at $20,000. */
const said: Values = { leads: 3120, conv: 0.06, tx: 1, sale: 20_000, margin: 0.4 }
const stages = { reached: 0.3, closed: 0.2 }
const roofing = funnelNumbersFor('roofing', null)
const install = funnelNumbersFor('hvac', 'install')

describe('fixGain', () => {
  it('wins back the realistic part of those lost at its stage, at their own rates', () => {
    const { stages: [reached] } = funnel({ enquiries: { count: 10, per: 'day' }, workdaysPerWeek: 6, rates: { reached: 0.3, closed: 0.2 }, sale: 20_000 })
    expect(fixGain(said, of('speed-to-lead'), { said: stages })).toBeCloseTo(reached!.recovery.realistic.revenue.year * 0.4)
  })

  it('uses the published share for a stage they did not say, and none that cannot fit what they said', () => {
    // 56% get an answer: 44 of 100 lost, a fifth won back, buying at 6 in 56.
    expect(fixGain(said, of('speed-to-lead'), { numbers: roofing })).toBeCloseTo(3120 * 0.44 * 0.2 * (0.06 / 0.56) * 20_000 * 0.4)
    // The published share who book is above the 30% they reach, so booking has no number.
    expect(fixGain(said, of('online-booking'), { said: stages, numbers: install })).toBeCloseTo(liftGain(said, 'conv'))
  })

  it('counts lost quotes only once it is known how many people booked', () => {
    const quotes = of('quote-follow-up')
    expect(fixGain(said, quotes, { said: stages })).toBeCloseTo(liftGain(said, 'conv'))
    expect(fixGain(said, quotes, { said: { ...stages, booked: 0.5 } })).toBeCloseTo(3120 * 0.15 * 0.6 * 0.2 * 20_000 * 0.4)
  })

  it('values keeping customers on those they have, and winning them back on how many there have been', () => {
    const v = { ...said, existing: 100, stay: 0.8 }
    expect(fixGain(v, of('rebooking'))).toBeCloseTo(keepGain(v)!)
    expect(fixGain(said, of('reactivation'))).toBeCloseTo(liftGain(said, 'tx'))
    // About 187 a year for 10 years, at most: 940 at the low end, and 3 in 100 buy.
    expect(fixGain(said, of('reactivation'), { years: 10 })).toBeCloseTo(940 * 0.03 * 20_000 * 0.4)
  })
})

describe('ranking on the call', () => {
  const offer = (id: string, price: number, own = false): Offer => {
    const { name, lever, stage } = of(id)
    const fix = { lever, stage: own ? null : stage }
    return { id: own ? 'own' : id, name, ...fix, price, value: (v, s) => fixGain(v, fix, { said: s, numbers: roofing }) }
  }
  const order = (offers: Offer[], signals = {}) => rankOffers({ offers, said, estimates: said, signals })

  it('puts speed to lead above review requests on the example call, whatever they cost', () => {
    for (const signals of [stages, {}]) expect(order([offer('review-requests', 100), offer('speed-to-lead', 9000)], signals).map((r) => r.offer.id)).toEqual(['speed-to-lead', 'review-requests'])
  })

  it('lists a service nobody can place after the ranked ones, and says when a value rests on a usual share', () => {
    const offers = [offer('speed-to-lead', 100, true), offer('review-requests', 100), offer('speed-to-lead', 100)]
    const ranked = order(offers, stages)
    expect(ranked.map((r) => r.offer.id)).toEqual(['speed-to-lead', 'review-requests', 'own'])
    expect(ranked[0]!.estimated).toBe(false)
    expect(order(offers)[0]).toMatchObject({ offer: { id: 'speed-to-lead' }, estimated: true })
  })
})

describe('ranking on a live call', () => {
  it('weighs a fix on the stages they said, once they said them', () => {
    const { lever, stage } = of('speed-to-lead')
    const speed: Offer = { id: 'speed', name: 'Speed to Lead', lever, stage, price: 9000, value: (v, s) => fixGain(v, { lever, stage }, { said: s, numbers: roofing }) }
    const quoted = (value: number) => ({ value, quote: 'q', at: 0 })
    const call = { ...newCall(), said: { leads: quoted(3120), sale: quoted(20_000), tx: quoted(1), margin: quoted(0.4) } }
    const [before] = repView(call, [speed], said).offers
    const [after] = repView({ ...call, funnel: { reached: quoted(0.3), closed: quoted(0.2) } }, [speed], said).offers
    expect(before).toMatchObject({ estimated: true })
    expect(after).toMatchObject({ estimated: false, value: expect.closeTo(3120 * 0.7 * 0.2 * 0.2 * 20_000 * 0.4) })
  })
})

describe('ranking before the call', () => {
  const services = ['review-requests', 'missed-call-text', 'online-booking', 'quote-follow-up', 'speed-to-lead'].map(of)
  const own = { id: 'own', name: 'A Service Of Their Own', lever: 'conv' as const, price: 1 }

  it('starts with the stage to look at first, then goes by what each wins back', () => {
    const names = (first: 'reached' | null) => rankFixes([own, ...services], { first, values: null, numbers: install }).map((s) => s.name)
    expect(names(null)).toEqual(['Quote Follow-Up', 'Missed-Call Text Back', 'Speed to Lead', 'Review Requests', 'Online Booking', 'A Service Of Their Own'])
    expect(names('reached').slice(0, 3)).toEqual(['Missed-Call Text Back', 'Speed to Lead', 'Quote Follow-Up'])
    expect(names('reached').at(-1)).toBe('A Service Of Their Own')
  })

  it('works with nothing published', () => {
    expect(rankFixes([own, ...services], { first: null, values: null })).toHaveLength(6)
  })

  it('knows the stage of every library service, and of an own one only when its lever has one', () => {
    for (const s of SERVICE_TEMPLATES) expect(fixStage(s)).toBe(s.stage)
    expect(fixStage({ lever: 'conv' })).toBeNull()
    expect(fixStage({ lever: 'sale' })).toBe('sale')
  })
})
