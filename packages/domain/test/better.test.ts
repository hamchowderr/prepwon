import { describe, expect, it } from 'vitest'
import { BETTER_EXAMPLES, betterVersion, newCall, type Problem, prospectView, SERVICE_TEMPLATES, type ServiceOption, withoutAmounts } from '../src/index.ts'

const service = (id: string, over: Partial<ServiceOption> = {}): ServiceOption => {
  const t = SERVICE_TEMPLATES.find((x) => x.id === id)!
  return { id, name: t.name, lever: t.lever, price: 1500, templateId: id, does: t.does, ...over }
}
const problem = (over: Partial<Problem> = {}): Problem => ({ lever: 'conv', problem: 'Replies may take a day.', quote: 'We reply within one business day', source: 'https://ridge.example/contact', ask: 'What happens next?', basis: 'business', ...over })
const build = (over: Partial<Parameters<typeof betterVersion>[0]> = {}) => betterVersion({ business: 'Ridge Roofing', problems: [problem()], lever: 'conv', services: [service('speed-to-lead')], ...over })

describe('betterVersion', () => {
  it('sets words read about the business beside what a customer would get, in its own name', () => {
    expect(build()).toEqual({
      business: 'Ridge Roofing',
      service: 'Speed to Lead',
      before: { quote: 'We reply within one business day', source: 'https://ridge.example/contact' },
      after: { serviceId: 'speed-to-lead', service: 'Speed to Lead', kind: 'text', message: 'Hi, this is Ridge Roofing. Thanks for getting in touch. We can help with that. Which time suits you?', replies: null, answer: 'Thank you, that time is yours. See you then.' },
    })
  })

  it('picks the service that answers what was found, over a cheaper one on the same lever', () => {
    const services = [service('online-booking', { price: 1 }), service('speed-to-lead')]
    expect(build({ services })?.service).toBe('Speed to Lead')
    expect(build({ services, problems: [problem({ problem: 'Booking may take a call.', quote: 'Call to schedule' })] })?.after).toMatchObject({ kind: 'booking', what: 'Book a time with Ridge Roofing' })
    // Reviews are about being found, whichever lever the finding was filed under.
    expect(build({ services: [...services, service('review-requests')], problems: [problem({ problem: 'Few people may see them.', quote: 'Based on 4 reviews' })] })?.service).toBe('Review Requests')
  })

  it('uses only what was found at this business, and never a quote with a price in it', () => {
    const none = [problem({ basis: 'industry' }), problem({ quote: 'Repairs from $450' })]
    expect(build({ problems: none })).toMatchObject({ service: 'Speed to Lead', before: null })
    expect(build({ problems: [...none, problem({ quote: 'Fill in the form' })] })?.before?.quote).toBe('Fill in the form')
  })

  it('describes a service there is nothing to try for, without any amount', () => {
    const own = service('voice-agent', { templateId: null, name: 'Front Desk', lever: 'conv', does: 'Answers every call. From $500 a month.' })
    expect(build({ services: [own] })?.after).toEqual({ kind: 'words', does: 'Answers every call.' })
    expect(build({ services: [service('speed-to-lead', { name: 'The $500 Package' })] })).toBeNull()
  })

  it('has none without a service that fits, or a business to name', () => {
    expect(build({ services: [] })).toBeNull()
    expect(build({ services: [service('tiered-options')] })).toBeNull()
    expect(build({ business: null })).toBeNull()
  })

  it('has an example for each service a prospect can try, with no amount in any', () => {
    for (const t of SERVICE_TEMPLATES) {
      const demo = BETTER_EXAMPLES[t.id]?.demo?.('Ridge Roofing')
      expect(demo?.kind, t.id).toBe(t.demo)
      for (const text of Object.values(demo ?? {}).flat()) if (text) expect(withoutAmounts(text)).toBe(text)
    }
  })

  it('reaches the prospect only while the rep shows it, and calls saved before it have none', () => {
    const s = newCall({ better: build() })
    expect(prospectView(s).better).toBeNull()
    expect(prospectView({ ...s, showBetter: true }).better?.service).toBe('Speed to Lead')
    const { better: _b, ...old } = s
    expect(prospectView({ ...old, showBetter: true }).better).toBeNull()
  })
})
