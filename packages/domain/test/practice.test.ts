import { describe, expect, it } from 'vitest'

import { PLAYBOOK_TEMPLATES, practiceOpening, practiceOwner, practicePrompt, type Report } from '../src/index.ts'

const report = (over: Partial<Report> = {}): Report => ({
  version: 1,
  prospect: { name: 'Ada Lee', email: 'ada@example.com', website: 'https://example.com' },
  company: { name: 'Example Roofing', domain: 'example.com', description: null },
  industry: 'Roofing',
  facts: [],
  notFound: [],
  problems: [{ lever: 'conv', problem: 'Quotes are never followed up', quote: '', source: '', ask: 'What happens after a quote?', basis: 'industry' }],
  focus: null,
  fixes: [],
  numbersToAsk: [],
  notes: [],
  ...over,
})
const usual = { leads: 1200, conv: 0.2, tx: 1, sale: 15000, margin: 0.3 }

describe('the owner of a practice call', () => {
  it("has the report's problem, and numbers near the industry's with the problem's lever lower", () => {
    const owner = practiceOwner(report(), usual, () => 0.5)
    expect(owner).toEqual({
      name: 'Ada Lee',
      business: 'Example Roofing',
      industry: 'Roofing',
      manner: 'burned',
      problem: { lever: 'conv', text: 'Quotes are never followed up' },
      numbers: { leads: 1200, conv: 0.14, tx: 1, sale: 15000, margin: 0.3 },
    })
  })

  it('has a usual problem on the focus lever when the report found none', () => {
    const focus = { lever: 'tx', name: 'Transactions', gain: 1, playbook: 'Roofing', source: '' } as const
    const owner = practiceOwner(report({ problems: [], focus }), usual, () => 0)
    expect(owner.problem).toEqual({ lever: 'tx', text: 'Customers buy once and never hear from you again.' })
  })

  it('does not know its numbers without a playbook', () => {
    const owner = practiceOwner(report({ industry: null }), null)
    expect(owner.numbers).toBeNull()
    expect(practicePrompt(owner)).toContain('You do not know your numbers by heart')
  })

  it('keeps every template to numbers an owner could say', () => {
    for (const t of PLAYBOOK_TEMPLATES)
      for (const r of [0, 0.3, 0.5, 0.999]) {
        const v = practiceOwner(report(), t.values, () => r).numbers!
        for (const n of Object.values(v)) expect(n, `${t.id} at ${r}`).toBeGreaterThan(0)
        expect(v.conv, t.id).toBeLessThanOrEqual(0.95)
        expect(v.margin, t.id).toBeLessThanOrEqual(0.95)
        expect(v.leads % 12, t.id).toBe(0)
      }
  })

  it('is told its problem and numbers, to hold them back, and never to coach', () => {
    const prompt = practicePrompt(practiceOwner(report(), usual, () => 0.5))
    expect(prompt).toContain('Quotes are never followed up')
    expect(prompt).toContain('about 100 a month')
    expect(prompt).toContain('about 14 out of every 100')
    expect(prompt).toContain('about $15,000')
    expect(prompt).toContain('about 30 cents of every dollar')
    expect(prompt).toContain('Give a number only when the rep asks')
    expect(prompt).toContain('Never coach')
  })

  it('drops braces and line breaks that came from a website', () => {
    const owner = practiceOwner(report({ prospect: { name: '{{x}}\nAda', email: '', website: '' } }), usual)
    expect(practiceOpening(owner)).toBe('Hello, x Ada speaking.')
    expect(practiceOpening(practiceOwner(report({ prospect: { name: '', email: '', website: '' } }), usual))).toBe('Hello?')
  })
})
