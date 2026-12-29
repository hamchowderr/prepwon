import { describe, expect, it } from 'vitest'
import { agreedPage, chargeOf, chargeText, type FollowUpPage, keepLines, payUrlOn, priceLines, amountsText, lineText, runningText, servicesOn, trialText, withoutAmounts } from '../src/index.ts'

const services = [
  { id: 's1', name: 'Missed-Call Text Back', price: 1500 },
  { id: 's2', name: 'Voice Agent', price: 3000 },
  { id: 's3', name: 'Review Requests', price: null },
]

describe('priceLines', () => {
  it('prices chosen services from the org list, dropping unknown and repeated ids', () => {
    expect(priceLines(['s2', 'nope', 's1', 's2', 's3'], services)).toEqual({
      lines: [
        { serviceId: 's2', name: 'Voice Agent', price: 3000 },
        { serviceId: 's1', name: 'Missed-Call Text Back', price: 1500 },
        { serviceId: 's3', name: 'Review Requests', price: null },
      ],
      total: 4500,
    })
  })

  it('has no total when nothing is priced', () => {
    expect(priceLines(['s3'], services).total).toBeNull()
    expect(priceLines([], services)).toEqual({ lines: [], total: null })
  })
})

describe('running costs', () => {
  const texts = { id: 't', name: 'Text Back', price: 1500, monthly: 197, runningNote: 'Texts, billed to you by the phone company', runningLimit: 40 }

  it('go on the line and into no total', () => {
    const page = priceLines(['t'], [texts])
    expect(page.lines[0]).toMatchObject({ runningNote: texts.runningNote, runningLimit: 40 })
    expect(page).toMatchObject({ total: 1500, monthly: 197 })
    expect(chargeOf(page)).toEqual({ once: 1500, monthly: 197 })
  })

  it('leave no trace on a line without them', () => {
    expect(priceLines(['t'], [{ ...texts, runningNote: null, runningLimit: null }]).lines).toEqual([{ serviceId: 't', name: 'Text Back', price: 1500, monthly: 197 }])
    expect(runningText({})).toBeNull()
  })

  it('are said apart from the price, with the note, the limit or both', () => {
    expect(runningText(texts)).toBe('Running costs: Texts, billed to you by the phone company. Up to $40 a month. Not part of this price.')
    expect(runningText({ runningNote: 'None!' })).toBe('Running costs: None! Not part of this price.')
    expect(runningText({ runningLimit: 0 })).toBe('Running costs: Up to $0 a month. Not part of this price.')
  })
})

describe('a paid trial', () => {
  const trial = { price: 200, days: 14, works: 'It answers nine calls in ten', after: 'We keep it on at the full price, or switch it off' }
  const list = [{ id: 'v', name: 'Voice Agent', price: 3000, monthly: 600, trial }, { id: 'r', name: 'Review Requests', price: 900, monthly: 120, trial: null }]

  it('is what is paid now, in place of both prices', () => {
    const page = priceLines(['v', 'r'], list)
    expect(page).toMatchObject({ total: 1100, monthly: 120 })
    expect(page.lines[0]).toMatchObject({ price: 3000, monthly: 600, trial })
    expect(page.lines[1]).not.toHaveProperty('trial')
    expect(priceLines(['v'], list)).not.toHaveProperty('monthly')
  })

  it('is left out when the rep sells the service at its full price', () => {
    expect(priceLines(['v', 'r'], list, { trialIds: [] })).toMatchObject({ total: 3900, monthly: 720 })
    expect(priceLines(['v'], list, { trialIds: [] }).lines[0]).not.toHaveProperty('trial')
  })

  it('reads as its price and length', () => {
    expect(trialText(trial)).toBe('$200 For 14 Days')
    expect(trialText({ price: 0, days: 1 })).toBe('Free For 1 Day')
    expect(lineText(list[0]!, '-')).toBe('$200 For 14 Days')
    expect(lineText(list[1]!, '-')).toBe('$900 + $120/mo')
    expect(lineText({ price: null }, 'Price On Request')).toBe('Price On Request')
  })
})

describe('chargeText', () => {
  it('names what is paid once and every month, to the cent, never summed', () => {
    expect(chargeText(chargeOf({ total: 1500.5, monthly: 497 }))).toBe('$1,500.50 once and $497 a month')
    expect(chargeText(chargeOf({ total: null, monthly: 99 }))).toBe('$99 a month')
    expect(chargeText(chargeOf({ total: 1500 }))).toBe('$1,500 once')
    expect(chargeOf({ total: null })).toEqual({ once: 0, monthly: 0 })
  })
})

describe('monthly prices', () => {
  const both = [
    { id: 'a', name: 'Voice Agent', price: 1500, monthly: 497 },
    { id: 'b', name: 'Review Requests', price: null, monthly: 99 },
    { id: 'c', name: 'Online Booking', price: 900 },
  ]

  it('totals what is paid once and what is paid every month apart', () => {
    expect(priceLines(['a', 'b', 'c'], both)).toMatchObject({ total: 2400, monthly: 596 })
    expect(priceLines(['b'], both)).toMatchObject({ total: null, monthly: 99 })
    expect(priceLines(['c'], both)).not.toHaveProperty('monthly')
  })

  it('works both totals out again when the prospect drops a part', () => {
    const page = { ...priceLines(['a', 'b', 'c'], both) } as FollowUpPage
    expect(keepLines(page, ['a'])).toMatchObject({ total: 1500, monthly: 497 })
    expect(keepLines(page, ['c'])).toMatchObject({ total: 900 })
    expect(keepLines(page, ['c'])).not.toHaveProperty('monthly')
  })

  it('keeps only the way to start they picked, with its own totals and name', () => {
    const page = { ...priceLines(['a'], both), second: { names: ['Start Small', 'Full Plan'], ...priceLines(['b', 'c'], both), payUrl: 'https://pay.example/full' } } as FollowUpPage
    const first = agreedPage(page, { option: 'first' })
    expect(first).toMatchObject({ total: 1500, monthly: 497, picked: 'Start Small', lines: [{ serviceId: 'a' }] })
    expect(first).not.toHaveProperty('second')
    const second = agreedPage(page, { option: 'second' })
    expect(second).toMatchObject({ ...priceLines(['b', 'c'], both), picked: 'Full Plan' })
    expect(second!.monthly).toBe(page.second!.monthly)
    // Parts of a page are not a pick, and nothing is agreed without one.
    expect(agreedPage(page, { serviceIds: ['a'] })).toBeNull()
    expect(servicesOn(page)).toEqual(['a', 'b', 'c'])
  })

  it('leaves a page with one way to start as it was', () => {
    const page = { ...priceLines(['a', 'c'], both) } as FollowUpPage
    expect(agreedPage(page, {})).toBe(page)
    expect(agreedPage(page, { serviceIds: ['c'] })).toEqual(keepLines(page, ['c']))
    expect(agreedPage(page, { serviceIds: [] })).toBeNull()
  })

  it('writes the two amounts side by side', () => {
    expect(amountsText({ price: 1500, monthly: 497 }, '-')).toBe('$1,500 + $497/mo')
    expect(amountsText({ price: null, monthly: 497 }, '-')).toBe('$497/mo')
    expect(amountsText({ price: 0, monthly: 497 }, '-')).toBe('$497/mo')
    expect(amountsText({ price: 1500 }, '-')).toBe('$1,500')
    expect(amountsText({ price: 0, monthly: null }, '-')).toBe('$0')
    expect(amountsText({ price: null, monthly: null }, '-')).toBe('-')
  })
})

describe('withoutAmounts', () => {
  it('drops sentences that state money and keeps the rest', () => {
    expect(withoutAmounts('Calls go to voicemail during jobs. That costs about $40,000 a year! We will fix it.')).toBe(
      'Calls go to voicemail during jobs. We will fix it.',
    )
    expect(withoutAmounts('It is 3k dollars. You get 4 trucks back on the road.')).toBe('You get 4 trucks back on the road.')
  })
})

describe('the pay link on the page', () => {
  const rep = { url: 'https://pay.example.com/a', source: 'rep' as const }
  const page = { lines: [], total: null }

  it('goes while there are two ways to pick from, and a rep\'s own link once only part of the plan is kept', () => {
    expect(payUrlOn(rep, {})).toBe(rep.url)
    expect(payUrlOn(null, {})).toBeNull()
    expect(payUrlOn({ ...rep, source: 'stripe' }, { second: { names: ['A', 'B'], ...page } })).toBeNull()
    expect(payUrlOn(rep, { offered: [] })).toBeNull()
    expect(payUrlOn({ ...rep, source: 'stripe' }, { offered: [] })).toBe(rep.url)
  })
})
