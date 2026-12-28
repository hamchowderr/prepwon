import { describe, expect, it } from 'vitest'

import { type AuditInputs, type AuditService, auditEvidence, auditFindings, auditInputProblem, auditPage, type CallState, NO_AUDIT_INPUTS, newCall, type Report, weeksToCover, wonBack } from '../src/index.ts'

const SITE = 'https://ridge-roofing.example'
const REPORT: Report = {
  version: 1,
  prospect: { name: 'Dana Owner', email: 'dana@ridge-roofing.example', website: SITE },
  company: { name: 'Ridge Roofing Co', domain: 'ridge-roofing.example', description: null },
  industry: 'Residential roofing',
  facts: [
    { field: 'site_links', label: 'Booking And Contact Links', source: `${SITE}/book`, quote: 'On the home page.', value: [
      'Checked 5 booking and contact links: 1 working, 2 dead, 1 blocked, 1 not opened',
      `"Book A Visit" goes to ${SITE}/book and is dead (answered 404)`,
      `"Contact" goes to ${SITE}/contact and works (answered 200)`,
      `"Get A Quote" goes to ${SITE}/quote and is dead (could not be reached)`,
      `"Schedule" goes to https://cal.example/ridge and refused the automated check, open it by hand (answered 403)`,
      '"Call Us" is a phone link (+15550100), not opened',
    ] },
    { field: 'site_speed', label: 'Mobile Site Speed', source: 'https://pagespeed.web.dev/analysis', quote: 'performance score 41 of 100', value: [`Google PageSpeed Insights, mobile test of ${SITE}: performance score 41 of 100; main content shows at 5.2 s`] },
    { field: 'search_rankings', label: 'Search Rankings By Service', source: 'https://dataforseo.com', quote: '1 of 2 services rank', value: ['1 of 2 services rank', `Roof Repair: position 4 for "roof repair boise" (${SITE}/repair)`, 'Gutters: no ranking found'] },
    { field: 'rating', label: 'Rating And Reviews', source: `${SITE}/reviews`, quote: '4.6 from 212 reviews', value: '4.6 from 212 reviews' },
    { field: 'tools_used', label: 'Tools They Use', source: SITE, quote: 'x', value: ['Private tool list'] },
  ],
  notFound: [],
  openQuestions: [{ field: 'reply_speed', label: 'Reply Speed', question: 'REP ASKS THIS', checked: 'Reply speed: the contact page' }],
  problems: [
    { lever: 'conv', problem: 'Calls during jobs may go to voicemail.', quote: 'Leave a message', source: `${SITE}/contact`, ask: 'REP ASKS THIS', basis: 'business', usual: 'missed-calls' },
    { lever: 'margin', problem: 'Jobs may run over.', quote: 'x', source: SITE, ask: 'REP ASKS THIS', basis: 'business' },
  ],
  focus: null,
  fixes: [],
  numbersToAsk: [],
  notes: ['REP NOTE'],
}
const line = (text: string, rep = false) => ({ speaker: rep ? 'Sam' : 'Dana', text, at: 1, rep })
const CALL: CallState = {
  ...newCall(),
  transcript: [line('What share become jobs?', true), line('Maybe three in ten turn into a job.'), line('A full roof is around twelve thousand.'), line('Half of our calls go to voicemail.')],
  said: { conv: { value: 0.3, quote: 'Maybe three in ten turn into a job', at: 1 }, sale: { value: 12000, quote: 'A full roof is around twelve thousand', at: 1 } },
  gap: { lever: 'conv', evidence: 'Half of our calls go to voicemail' },
}
const LOG: AuditInputs['phone'] = { from: 'log', agreed: false, period: 'week', total: 60, missed: 14, slow: 5 }
const SERVICES: AuditService[] = [
  { id: 'a', name: 'Review Requests', price: 300, templateId: 'review-requests', lever: 'leads' },
  { id: 'b', name: 'Missed-Call Text Back', price: 1500, templateId: 'missed-call-text', lever: 'leads' },
  { id: 'c', name: 'Voice Agent', price: null, templateId: 'voice-agent', lever: 'leads' },
]
const about = { from: 'Acme Automation', to: { name: 'Dana Owner', company: 'Ridge Roofing Co' }, services: SERVICES, fee: null }
const inputs = (part: Partial<AuditInputs>): AuditInputs => ({ ...NO_AUDIT_INPUTS, ...part })
const find = (part: Partial<AuditInputs>, id: string, report: Report | null = REPORT, call: CallState | null = CALL) => auditFindings(auditEvidence(report, call), inputs(part)).findings.find((f) => f.id === id)

describe('the lead leak audit', () => {
  it('gives every finding a source and one of the three labels, and carries nothing written for the rep', () => {
    const page = auditPage(auditEvidence(REPORT, CALL), inputs({ phone: LOG }), about)
    for (const f of page.findings) {
      expect(['confirmed', 'assumed', 'ask']).toContain(f.label)
      expect(f.source.name).not.toBe('')
    }
    expect(JSON.stringify(auditEvidence(REPORT, CALL)) + JSON.stringify(page)).not.toMatch(/REP |Private tool list|Jobs may run over/)
  })

  it("works a cost out from the owner's own numbers to one amount, with its sum", () => {
    const cost = find({ phone: LOG }, 'missed-calls')!.cost!
    // 14 a week is 61 a month: 61 × 30% × $12,000.
    expect(cost).toMatchObject({ low: 219600, high: 219600, text: '$219,600', sum: '61 × 30% × $12,000 = $219,600 a month' })
    expect(cost.factors[0]!.note).toBe('14 in one week × 52 ÷ 12')
    expect(find({ phone: LOG, rate: 0.255, sale: 999.6 }, 'missed-calls')!.cost!.sum).toBe('61 × 25.5% × $1,000 = $15,555 a month')
  })

  it('shows a range whenever a number is assumed', () => {
    const slow = find({ phone: { ...LOG!, period: 'month' } }, 'slow-replies')!.cost!
    expect(slow.sum).toBe('5 × 10% to 33% × 30% × $12,000 = $1,800 to $5,940 a month')
    // Dental publishes both numbers, so half of each to all of it stands in for the owner's.
    const dental = find({ phone: { ...LOG!, period: 'month' } }, 'missed-calls', { ...REPORT, industry: 'Dental practice' }, null)!.cost!
    expect(dental.low).toBeLessThan(dental.high)
    expect(dental.factors.slice(1).every((f) => f.note.startsWith('Assumed') && f.source)).toBe(true)
  })

  it('gives no cost when a number is neither given nor published, and says what it needs', () => {
    const f = find({ phone: LOG, sale: 900 }, 'missed-calls', REPORT, null)!
    expect(f.cost).toBeNull()
    expect(f.needs).toBe('A cost needs the share of enquiries that become customers.')
  })

  it('does not use words the owner never said', () => {
    const made: CallState = { ...CALL, transcript: [line('Maybe three in ten turn into a job. A full roof is around twelve thousand. Half of our calls go to voicemail.', true)] }
    expect(auditEvidence(REPORT, made)).toMatchObject({ rate: null, sale: null, told: null })
    expect(find({}, 'told')).toMatchObject({ label: 'confirmed', stage: 'answer', detail: '“Half of our calls go to voicemail”' })
  })

  it("shows call counts only from the owner's log or a test they agreed to", () => {
    expect(find({}, 'missed-calls')).toMatchObject({ label: 'ask', leak: false, cost: null })
    const test = { ...LOG!, from: 'test', total: 5, missed: 3, slow: null } as const
    expect(auditInputProblem(inputs({ phone: test }))).toMatch(/agreed/)
    expect(find({ phone: test }, 'missed-calls')!.label).toBe('ask')
    const agreed = find({ phone: { ...test, agreed: true } }, 'missed-calls')!
    // A handful of test calls says nothing about how many real ones are missed.
    expect(agreed).toMatchObject({ label: 'confirmed', detail: '3 of 5 test calls went unanswered.', cost: null })
    expect(agreed.needs).toMatch(/phone log/)
  })

  it('refuses counts that cannot be right', () => {
    expect(auditInputProblem(NO_AUDIT_INPUTS)).toBeNull()
    expect(auditInputProblem(inputs({ phone: LOG }))).toBeNull()
    expect(auditInputProblem(inputs({ phone: { ...LOG!, missed: 61 } }))).toMatch(/more missed calls/)
    expect(auditInputProblem(inputs({ phone: { ...LOG!, missed: null, slow: null } }))).toMatch(/Add/)
    expect(auditInputProblem(inputs({ phone: { ...LOG!, from: 'test', agreed: true, total: null } }))).toMatch(/how many tests/)
    expect(auditInputProblem(inputs({ phone: { ...LOG!, from: 'test', agreed: true, total: 3, missed: 1 } }))).toMatch(/slow replies than tests/)
  })

  it('counts none as nothing lost', () => {
    expect(find({ phone: { ...LOG!, missed: 0 }, quiet: 0 }, 'missed-calls')).toMatchObject({ leak: false, cost: null, needs: null })
    expect(find({ quiet: 0 }, 'quiet-quotes')).toMatchObject({ leak: false, cost: null })
    expect(find({ quiet: 10 }, 'quiet-quotes')!.cost!.sum).toBe('10 × 10% to 33% × $12,000 = $12,000 to $39,600 a month')
  })

  it('calls a link broken only when the website said so, and lists what did not open', () => {
    const { findings, notChecked } = auditFindings(auditEvidence(REPORT, CALL), NO_AUDIT_INPUTS)
    expect(findings.find((f) => f.id === 'broken-links')).toMatchObject({ leak: true, detail: '“Book A Visit” answered 404 when we opened it.', source: { url: `${SITE}/book` } })
    expect(findings.find((f) => f.id === 'site_links')!.detail).toBe('One link we opened works: “Contact”.')
    expect(notChecked.find((n) => n.name === 'Booking And Contact Links')!.looked).toMatch(/“Get A Quote”, “Schedule” did not open/)
  })

  it('lists every public check that has no answer, never as fine', () => {
    const { findings, notChecked } = auditFindings(auditEvidence(REPORT, CALL), NO_AUDIT_INPUTS)
    expect(notChecked.find((n) => n.name === 'The Reply Time You Promise')!.looked).toBe('We looked here: the contact page.')
    expect(notChecked.map((n) => n.name)).toContain('Replies To Reviews')
    expect(findings.some((f) => f.id === 'reply_speed')).toBe(false)
    const none = auditFindings(auditEvidence(null, null), NO_AUDIT_INPUTS)
    expect(none.notChecked).toHaveLength(9)
    expect(none.findings.every((f) => f.label === 'ask')).toBe(true)
  })

  it('reads speed against the time Google counts as good', () => {
    expect(find({}, 'site_speed')).toMatchObject({ leak: true, detail: 'The main content shows after 5.2 seconds. Google counts 2.5 seconds or less as good.' })
    const at = (value: string[]) => ({ ...REPORT, facts: [{ field: 'site_speed', label: '', source: SITE, quote: null, value }] })
    expect(find({}, 'site_speed', at(['Real Chrome users on phones: main content shows at 1.9 s (good)']))).toMatchObject({ leak: false, source: { name: 'Chrome UX Report' } })
    const none = auditFindings(auditEvidence(at(['performance score 41 of 100']), null), NO_AUDIT_INPUTS)
    expect(none.notChecked.map((n) => n.name)).toContain('Website Speed On A Phone')
  })

  it('never confirms that a service has no ranking', () => {
    expect(find({}, 'unranked')).toMatchObject({ label: 'assumed', leak: true })
    expect(find({}, 'unranked')!.detail).toMatch(/no ranking for Gutters\./)
    expect(find({}, 'search_rankings')!.detail).toBe('Roof Repair: position 4 for "roof repair boise".')
  })

  it("drops a likely problem once the owner's count answers it", () => {
    const id = 'problem-calls-during-jobs-may-go-to-voicemail'
    expect(find({}, id)).toMatchObject({ label: 'assumed', stage: 'answer', quote: 'Leave a message' })
    expect(find({ phone: LOG }, id)).toBeUndefined()
  })

  it('ends on one priced fix for the largest leak, or the ones the rep picks', () => {
    const e = auditEvidence(REPORT, CALL)
    const page = (part: Partial<AuditInputs>, services = SERVICES) => auditPage(e, inputs({ phone: LOG, ...part }), { ...about, services })
    expect(page({}).fix).toMatchObject({ name: 'Missed-Call Text Back', price: 1500, leak: { id: 'missed-calls' } })
    expect(page({ serviceId: 'a', leakId: 'broken-links' }).fix).toMatchObject({ name: 'Review Requests', leak: { id: 'broken-links' } })
    // A service with no price cannot be the first fix.
    expect(page({ serviceId: 'c' }).fix!.serviceId).toBe('b')
    expect(page({}, [SERVICES[2]!]).fix).toBeNull()
  })

  it('leaves out what the rep took off, and never offers to fix it', () => {
    const page = auditPage(auditEvidence(REPORT, CALL), inputs({ phone: LOG, removed: ['missed-calls'], leakId: 'missed-calls' }), { ...about, fee: { amount: 500, days: 30 } })
    expect(page.findings.some((f) => f.id === 'missed-calls')).toBe(false)
    expect(page.fix!.leak!.id).toBe('slow-replies')
    expect(page.fee).toEqual({ amount: 500, days: 30 })
  })

  it("draws the calls only from the owner's own log, with every call in it", () => {
    const calls = (phone: AuditInputs['phone'], removed: string[] = []) => auditPage(auditEvidence(REPORT, CALL), inputs({ phone, removed }), about).calls
    expect(calls(LOG)).toMatchObject({ total: 60, missed: 14, period: 'week' })
    expect(calls(null)).toBeNull()
    expect(calls({ ...LOG!, total: null })).toBeNull()
    expect(calls({ ...LOG!, missed: 0 })).toBeNull()
    expect(calls({ ...LOG!, from: 'test', agreed: true })).toBeNull()
    expect(calls(LOG, ['missed-calls'])).toBeNull()
  })

  it('works out calls won back the way the finding does, and nothing without both numbers', () => {
    const page = auditPage(auditEvidence(REPORT, CALL), inputs({ phone: LOG }), about)
    // 4 a week is 17 a month: 17 × 30% × $12,000.
    expect(wonBack(page.calls!, 4)!.sum).toBe('17 × 30% × $12,000 = $61,200 a month')
    expect(wonBack(page.calls!, 14)).toEqual(page.findings.find((f) => f.id === 'missed-calls')!.cost)
    expect(wonBack(page.calls!, 0)).toBeNull()
    const none = auditPage(auditEvidence(REPORT, null), inputs({ phone: LOG }), about).calls!
    expect(none.worth).toBeNull()
    expect(wonBack(none, 4)).toBeNull()
  })

  it('says when a price is covered, from the high end to the low, after the monthly price', () => {
    // $5,200 a month is $1,200 a week.
    expect(weeksToCover({ low: 5200, high: 5200 }, { price: 1500, monthly: null })).toEqual({ first: 2, last: 2 })
    expect(weeksToCover({ low: 2600, high: 5200 }, { price: 2400, monthly: null })).toEqual({ first: 2, last: 4 })
    expect(weeksToCover({ low: 100, high: 5350 }, { price: 1200, monthly: 150 })).toEqual({ first: 1, last: null })
    expect(weeksToCover({ low: 100, high: 150 }, { price: 1200, monthly: 150 })).toBeNull()
    expect(weeksToCover({ low: 5200, high: 5200 }, { price: null, monthly: 150 })).toBeNull()
  })

  it("compares only the owner's own numbers, and only with a published one", () => {
    const compare = (report: Report, part: Partial<AuditInputs>, call: CallState | null = null) => auditPage(auditEvidence(report, call), inputs(part), about).compare
    const dental = { ...REPORT, industry: 'Dental practice' }
    expect(compare(dental, { rate: 0.4 })).toMatchObject([
      { id: 'rate', theirs: 0.4, usual: 0.55, standing: 'behind', who: 'Dental Practice', source: expect.stringMatching(/^https:/) },
      { id: 'site_speed', theirs: 5.2, usual: 2.5, standing: 'behind', source: 'https://web.dev/articles/lcp' },
    ])
    expect(compare(dental, {}, CALL)[0]).toMatchObject({ id: 'rate', theirs: 0.3 })
    // Not given by the owner; no published number for roofing; taken off by the rep.
    expect(compare(dental, {}).map((c) => c.id)).toEqual(['site_speed'])
    expect(compare(REPORT, { rate: 0.4 }).map((c) => c.id)).toEqual(['site_speed'])
    expect(compare(dental, { removed: ['site_speed'] })).toEqual([])
  })

  it('adds the contact list as counts, and lists what its columns could not answer', () => {
    const contacts: AuditInputs['contacts'] = { people: 900, stages: { interested: 500, active: 100, past: 250, unsorted: 50 }, services: [{ name: 'Roof Repair', interested: 300, active: 60, past: 90, unsorted: 10 }], oldLeads: 212, pastQuiet: 1, conflicts: 14, loneTags: 1, duplicates: 0, emailedNoSignup: null }
    const e = auditEvidence(null, null)
    const { findings, notChecked } = auditFindings(e, inputs({ contacts }))
    const of = (id: string) => findings.find((f) => f.id === id)
    expect(of('old-leads')).toMatchObject({ stage: 'book', label: 'confirmed', leak: true, cost: null, detail: '212 people asked over 90 days ago, never bought and got no contact in the last 90 days.', source: { name: 'Your contact list, 900 people' } })
    expect(of('past-customers')!.detail).toBe('1 person stopped being a customer and got no contact in the last 90 days.')
    expect(of('mixed-tags')).toMatchObject({ leak: false, detail: '14 people have tags that disagree with each other or with what they bought. 1 tag is on one person only.' })
    expect(of('duplicates')).toMatchObject({ leak: false, detail: '0 records repeat someone already in the list.' })
    expect(of('emailed-no-signup')).toBeUndefined()
    expect(notChecked).toContainEqual({ name: 'Emailed Without Signing Up', looked: 'Your contact list has no record of both emails sent and who signed up.' })
    // None found is nothing lost.
    expect(auditFindings(e, inputs({ contacts: { ...contacts, oldLeads: 0 } })).findings.find((f) => f.id === 'old-leads')).toMatchObject({ leak: false, detail: 'Nobody asked over 90 days ago, never bought and got no contact in the last 90 days.' })

    const services: AuditService[] = [...SERVICES, { id: 'r', name: 'Win-Back', price: 900, templateId: 'reactivation', lever: 'tx' }]
    const page = auditPage(e, inputs({ contacts }), { ...about, services })
    expect(page.list).toEqual({ people: 900, stages: contacts.stages, services: contacts.services })
    expect(page.fix).toMatchObject({ name: 'Win-Back', leak: { id: 'old-leads' } })
    // A page shared before lists existed still compares as unchanged.
    expect('list' in auditPage(e, NO_AUDIT_INPUTS, about)).toBe(false)
  })
})
