import { describe, expect, it } from 'vitest'

import { PLAYBOOK_TEMPLATES, practiceOpening, practiceOwner, practicePrompt, practiceReview, type Report } from '../src/index.ts'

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
      problem: { lever: 'conv', text: 'Quotes are never followed up', ask: 'What happens after a quote?' },
      numbers: { leads: 1200, conv: 0.14, tx: 1, sale: 15000, margin: 0.3 },
    })
  })

  it('has a usual problem on the focus lever when the report found none', () => {
    const focus = { lever: 'tx', name: 'Transactions', gain: 1, playbook: 'Roofing', source: '' } as const
    const owner = practiceOwner(report({ problems: [], focus }), usual, () => 0)
    expect(owner.problem).toEqual({ lever: 'tx', text: 'Customers buy once and never hear from you again.', ask: 'What happens with a customer after the first job is done?' })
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
        for (const n of Object.values(v)) if (n !== null) expect(n, `${t.id} at ${r}`).toBeGreaterThan(0)
        expect(v.conv, t.id).toBeLessThanOrEqual(0.95)
        expect(v.margin === null, t.id).toBe(t.values.margin === null)
        expect(v.margin ?? 0.5, t.id).toBeLessThanOrEqual(0.95)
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

  it('has never worked out a margin nobody publishes, and still knows the rest', () => {
    const owner = practiceOwner(report(), { ...usual, margin: null }, () => 0.5)
    expect(owner.numbers).toEqual({ leads: 1200, conv: 0.14, tx: 1, sale: 15000, margin: null })
    const prompt = practicePrompt(owner)
    expect(prompt).toContain('after the labor and materials for the job: you have never worked it out')
    expect(prompt).toContain('about $15,000')
    expect(prompt).not.toContain('cents of every dollar')
  })

  it('drops braces and line breaks that came from a website', () => {
    const owner = practiceOwner(report({ prospect: { name: '{{x}}\nAda', email: '', website: '' } }), usual)
    expect(practiceOpening(owner)).toBe('Hello, x Ada speaking.')
    expect(practiceOpening(practiceOwner(report({ prospect: { name: '', email: '', website: '' } }), usual))).toBe('Hello?')
  })
})

describe('the review of a practice call', () => {
  const owner = practiceOwner(report(), usual, () => 0.5)
  const line = (rep: boolean, text: string) => ({ speaker: rep ? 'You' : 'Ada Lee', text, at: 0, rep })
  const lines = [
    line(false, 'Hello, Ada Lee speaking.'),
    line(true, 'How many enquiries a month?'),
    line(false, 'About a hundred.'),
    line(true, 'And after a quote goes out?'),
    line(false, 'Nothing, honestly.'),
    line(false, 'Can you send me something?'),
    line(true, 'I will send a plan on Friday.'),
  ]
  const none = { numbers: [], problem: null, nextStep: null }

  it('quotes what was found, and gives a question for each miss', () => {
    const r = practiceReview(owner, lines, { numbers: [{ lever: 'leads', rep: 1, owner: 2 }], problem: { rep: 3, owner: 4 }, nextStep: { rep: 6, owner: 5 } })
    expect(r.numbers.map((n) => [n.lever, n.found?.owner ?? n.question])).toEqual([
      ['leads', 'About a hundred.'],
      ['conv', 'Out of ten enquiries, how many become customers?'],
      ['tx', 'How many times does a customer buy from you in a year?'],
      ['sale', 'What does a typical sale come to?'],
      ['margin', 'Out of every $100 from a sale, how much is left after the labor and materials for that job?'],
    ])
    expect(r.problem).toEqual({
      lever: 'conv',
      text: 'Quotes are never followed up',
      question: 'What happens after a quote?',
      found: { rep: 'And after a quote goes out?', owner: 'Nothing, honestly.' },
    })
    expect(r.nextStep).toEqual({ rep: 'I will send a plan on Friday.', owner: 'Can you send me something?' })
    expect(r.repPercent).toBe(56) // 18 of 32 words
  })

  it('counts a finding as a miss unless both lines exist, one from each side, the answer last', () => {
    for (const [rep, ownerLine] of [[1, 40], [-1, 2], [0, 2], [1, 3], [3, 2], [1.5, 2]] as const) {
      const at = { rep, owner: ownerLine }
      const r = practiceReview(owner, lines, { ...none, numbers: [{ lever: 'leads', ...at }], problem: at })
      expect([r.numbers[0]!.found, r.problem.found], `${rep} and ${ownerLine}`).toEqual([null, null])
    }
    expect(practiceReview(owner, [], none)).toMatchObject({ repPercent: 0, nextStep: null })
  })
})
