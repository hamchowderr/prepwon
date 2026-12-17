import { describe, expect, it } from 'vitest'
import { priceLines, withoutAmounts } from '../src/index.ts'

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

describe('withoutAmounts', () => {
  it('drops sentences that state money and keeps the rest', () => {
    expect(withoutAmounts('Calls go to voicemail during jobs. That costs about $40,000 a year! We will fix it.')).toBe(
      'Calls go to voicemail during jobs. We will fix it.',
    )
    expect(withoutAmounts('It is 3k dollars. You get 4 trucks back on the road.')).toBe('You get 4 trucks back on the road.')
  })
})
