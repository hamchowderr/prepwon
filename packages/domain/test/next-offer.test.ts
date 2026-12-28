import { describe, expect, it } from 'vitest'

import { nextOffer, type ServiceOption } from '../src/index.ts'

const service = (id: string, lever: ServiceOption['lever'], price: number | null, monthly: number | null = null): ServiceOption => ({ id, name: `Service ${id}`, lever, price, monthly })
const services = [service('text', 'leads', 1200), service('quotes', 'conv', 2200), service('chat', 'conv', null), service('booking', 'conv', 900, 100), service('back', 'tx', 1500)]
const conv = { lever: 'conv' as const, text: 'Quotes go quiet.' }
const leads = { lever: 'leads' as const, text: 'Calls go unanswered.' }
const bought = (id: string) => ({ serviceId: id, name: `Service ${id}` })

describe('nextOffer', () => {
  it('picks the cheapest priced service for the first gap nothing they bought works on', () => {
    const next = nextOffer([leads, conv], [bought('text')], services)
    expect(next).toMatchObject({ service: services[3], gap: conv })
    expect(next?.notBought.map((s) => s.id)).toEqual(['booking', 'back', 'quotes', 'chat'])
  })

  it('offers one without a price only when no other works on the gap', () => {
    expect(nextOffer([conv], [bought('text')], [services[0]!, services[2]!])?.service.id).toBe('chat')
  })

  it('gives none when every gap is worked on, none was confirmed, or no service fits', () => {
    expect(nextOffer([leads, conv], [bought('text'), bought('quotes')], services)).toBeNull()
    expect(nextOffer([], [bought('text')], services)).toBeNull()
    expect(nextOffer([{ lever: 'margin', text: 'Typed twice.' }], [bought('text')], services)).toBeNull()
  })

  it('gives none when what they bought is unknown or no longer in the library', () => {
    expect(nextOffer([conv], [], services)).toBeNull()
    expect(nextOffer([conv], [bought('text'), bought('gone')], services)).toBeNull()
  })

  it('knows a service added again under the same name as bought', () => {
    expect(nextOffer([conv], [{ serviceId: 'old', name: 'service booking ' }], services)).toBeNull()
  })
})
