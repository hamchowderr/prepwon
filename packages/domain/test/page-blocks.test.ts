import { describe, expect, it } from 'vitest'
import {
  type BlockEvidence,
  blockSources,
  capacitySums,
  checkBlocks,
  comparisonsFor,
  filledMonthly,
  type FollowUpPage,
  forProspect,
  keepLines,
  withKeeps,
  ownerTurns,
  ownerTurnsFrom,
  type ProposedBlocks,
  reportComparisons,
  type SaidFunnel,
  sharesIn,
  weekItAddsUp,
  withDemosOf,
} from '../src/index.ts'

const unit = { one: 'appointment', many: 'appointments', per: 'week' as const }
const LEAVES = 'one in four leaves without booking the next cleaning'
const evidence = (over: Partial<BlockEvidence> = {}): BlockEvidence => ({
  owner: [
    { text: 'I want the two chairs I have full first.', at: 192 },
    { text: 'Fourteen, maybe, out of eighty.', at: 588 },
    { text: `The bigger thing is ${LEAVES}.`, at: 610 },
    { text: 'My front desk spends the day on phone tag. No robots on my phones.', at: 900 },
  ],
  capacity: { sums: capacitySums({ room: 80, empty: 14 }, unit)!, worth: 210, unit, quote: 'Fourteen, maybe, out of eighty', at: 588 },
  waiting: null,
  comparisons: comparisonsFor('dental', null),
  putsOff: ['Being sold to'],
  openQuestions: ['Does online booking work with their system?'],
  nextSteps: [{ step: 'Check the booking system together', when: 'Thursday' }],
  services: [
    { id: 's1', name: 'Rebooking Reminders', demo: 'text' },
    { id: 's2', name: 'Online Booking', demo: 'booking' },
    { id: 's3', name: 'CRM and Reporting', demo: null },
    { id: 's4', name: 'Our Own Service', demo: 'any' },
  ],
  ...over,
})
const nothing: ProposedBlocks = { goalQuote: null, leak: null, comparisons: [], demos: [], people: [], leftOut: [], questions: [], steps: [] }
const all: ProposedBlocks = {
  goalQuote: 'I want the two chairs I have full first',
  leak: { quote: LEAVES, share: 0.25, what: 'finish a cleaning and leave without the next one booked' },
  comparisons: [{ id: 'rebooked', share: 0.75, quote: LEAVES }],
  demos: [
    { service: 's1', kind: 'text', words: 'Your next cleaning is due. Would one of these work?', replies: null, answer: 'You are set. Reply C to change it.' },
    { service: 's2', kind: 'booking', words: 'First visit: cleaning and exam', replies: null, answer: null },
  ],
  people: [{ role: 'office', scene: 'pile', who: 'Front Desk', quote: 'my front desk spends the day on phone tag', stops: 'Phone tag', starts: 'One short list' }],
  leftOut: [
    { name: 'An AI On Your Phones', why: 'Your desk already does this well.', picture: 'assistant', putsOff: null, quote: 'No robots on my phones' },
    { name: 'More Ads', why: 'Keep the people you have first.', picture: 'ads', putsOff: 0, quote: null },
  ],
  questions: [{ question: 'Will this work with our system?', answer: null, quote: null, open: 0 }],
  steps: [{ next: 0, title: 'We check your booking system', detail: 'Half an hour, together.' }],
}

describe('checkBlocks', () => {
  it('keeps every part the call supports, and says where each came from', () => {
    const b = checkBlocks(all, evidence())
    expect(b.goal).toEqual({ quote: 'I want the two chairs I have full first', source: 'Call 03:12: “I want the two chairs I have full first”' })
    expect(b.capacity).toMatchObject({ room: 80, empty: 14, worth: 210 })
    // 80 less 14 is 66, and one in four of those is 16.
    expect(b.leak).toMatchObject({ share: 0.25, count: 16 })
    expect(b.leak!.source).toContain('80 less 14 empty is 66')
    expect(b.compare).toMatchObject([{ id: 'rebooked', theirs: 0.75, usual: 0.76, top: 0.92, standing: 'usual' }])
    expect(b.compare![0]!.source).toContain('https://henryscheinone.com/')
    expect(b.people).toHaveLength(1)
    expect(b.leftOut!.map((x) => x.source)).toEqual(['Call 15:00: “No robots on my phones”', 'What puts owners in this industry off: Being sold to'])
    expect(b.leftOut!.map((x) => x.picture)).toEqual(['assistant', 'ads'])
    expect(b.questions).toEqual([{ question: 'Will this work with our system?', answer: null, source: 'Left open in the call notes: Does online booking work with their system?' }])
    expect(b.steps).toMatchObject([{ when: 'Thursday', title: 'We check your booking system' }])
    expect(blockSources(b).map((s) => s.key)).toEqual(['goal', 'capacity', 'leak', 'compare', 'tryIt', 'people', 'leftOut', 'questions', 'steps'])
  })

  it('drops anything whose quote the owner never said', () => {
    const b = checkBlocks(all, evidence({ owner: [{ text: 'Hello.', at: 1 }], capacity: null, openQuestions: [], nextSteps: [], putsOff: [] }))
    // A demo quotes nobody: it shows the service, not the call.
    expect(Object.keys(b)).toEqual(['tryIt'])
    expect(checkBlocks(nothing, evidence({ capacity: null }))).toEqual({})
  })

  it('puts a real example on the page only in the owner’s words, and not twice', () => {
    const [said] = evidence().owner
    expect(checkBlocks(nothing, evidence({ capacity: null, example: said!.text })).example).toEqual({ quote: said!.text, source: expect.stringContaining(said!.text) })
    expect(checkBlocks(nothing, evidence({ capacity: null, example: 'Last Friday we lost a patient' }))).toEqual({})
    expect(checkBlocks(all, evidence({ example: all.leak!.quote })).example).toBeUndefined()
  })

  it('has no numbers part when no numbers were said', () => {
    const b = checkBlocks(all, evidence({ capacity: null }))
    expect(b.capacity).toBeUndefined()
    expect(b.leak).toMatchObject({ count: null, unit: null })
  })

  it('drops a share that is not the one in the quote', () => {
    const b = checkBlocks({ ...all, leak: { ...all.leak!, share: 0.4 }, comparisons: [{ id: 'rebooked', share: 0.9, quote: LEAVES }] }, evidence())
    expect(b.leak).toBeUndefined()
    expect(b.compare).toBeUndefined()
  })

  it('keeps a demo only when its service is on the page and names that kind, one of each kind', () => {
    const [text, booking] = all.demos
    const kinds = (demos: ProposedBlocks['demos']) => checkBlocks({ ...all, demos }, evidence()).tryIt?.map((d) => `${d.service} ${d.kind}`)
    expect(kinds(all.demos)).toEqual(['Rebooking Reminders text', 'Online Booking booking'])
    // A reminder is not a booking screen, a report has no demo, and one off the page shows nothing.
    expect(kinds([{ ...booking!, service: 's1' }, { ...text!, service: 's3' }, { ...text!, service: 'gone' }])).toBeUndefined()
    // The org's own service can be either.
    expect(kinds([{ ...booking!, service: 's4' }, { ...text!, service: 's4' }, text!])).toEqual(['Our Own Service booking', 'Our Own Service text'])
    // A conversation needs an answer, and something to tap.
    expect(kinds([{ ...text!, answer: null }])).toBeUndefined()
    expect(kinds([{ ...text!, replies: [' '] }])).toBeUndefined()
  })

  it('drops amounts from a demo, and the demo of a service taken off the page', () => {
    const b = checkBlocks({ ...all, demos: [{ ...all.demos[0]!, words: 'Your cleaning is due. It is $90.' }] }, evidence())
    expect(b.tryIt).toMatchObject([{ message: 'Your cleaning is due.', replies: null }])
    expect(withDemosOf(b, ['s1']).tryIt).toHaveLength(1)
    expect('tryIt' in withDemosOf(b, ['s2'])).toBe(false)
  })

  it('drops a comparison with no published number', () => {
    expect(checkBlocks({ ...all, comparisons: [{ id: 'made-up', share: 0.75, quote: LEAVES }] }, evidence()).compare).toBeUndefined()
    expect(checkBlocks(all, evidence({ comparisons: [] })).compare).toBeUndefined()
  })

  it('never leaves out a service that is on the page, and drops amounts from the words', () => {
    const b = checkBlocks(
      { ...all, leftOut: [{ name: 'rebooking reminders', why: 'No.', picture: 'other', putsOff: 0, quote: null }, { name: 'More Ads', why: 'Not yet. It costs $4,000 a month.', picture: 'ads', putsOff: 0, quote: null }] },
      evidence(),
    )
    expect(b.leftOut).toMatchObject([{ name: 'More Ads', why: 'Not yet.' }])
  })
})

describe('sharesIn', () => {
  it.each([
    ['about 25% of them', 0.25],
    ['one in four leaves', 0.25],
    ['one in four leaves', 0.75],
    ['maybe a third', 1 / 3],
    ['half the people', 0.5],
    ['sixty ask and thirty-six come', 0.6],
    ['36 of the 60', 0.6],
    ['three quarters of them', 0.75],
  ])('%s', (quote, share) => {
    expect(sharesIn(quote).some((s) => Math.abs(s - share) < 0.001)).toBe(true)
  })
  it('finds none in a quote with no share', () => {
    expect(sharesIn('a lot of people leave')).toEqual([])
    expect(sharesIn('about fourteen')).toEqual([])
  })
})

describe("the owner's turns", () => {
  it("joins the owner's lines in a row and never runs one across the rep's", () => {
    const line = (text: string, at: number, rep = false) => ({ text, at, rep })
    expect(ownerTurns([line('We lose', 1), line('one in four.', 2), line('Really?', 3, true), line('Yes.', 4)])).toEqual([{ text: 'We lose one in four.', at: 1 }, { text: 'Yes.', at: 4 }])
  })
  it('reads only the speaker with the owner’s name from a transcript', () => {
    const t = 'Dana Ortiz: We miss half.\nSam Rivera: Half?\nDana: Yes: half.'
    expect(ownerTurnsFrom(t, 'Dana Owner')).toEqual([{ text: 'We miss half.', at: null }, { text: 'Yes: half.', at: null }])
    expect(ownerTurnsFrom(t, 'Priya')).toEqual([])
    expect(ownerTurnsFrom(t, '')).toEqual([])
  })
})

describe('what waiting costs', () => {
  const said = (value: number, quote: string, at = 60) => ({ value, quote, at })
  const words = 'Ten calls a day, five days a week. We get back to 60%, and one in four of those buys. A roof is about twelve grand.'
  const funnel = {
    enquiries: { ...said(10, 'Ten calls a day'), per: 'day' as const },
    workdays: said(5, 'five days a week'),
    reached: said(0.6, 'We get back to 60%'),
    closed: said(0.25, 'one in four of those buys'),
  }
  const sale = said(12000, 'A roof is about twelve grand')
  const waiting = (w: SaidFunnel, s = sale, owner = words) =>
    checkBlocks(nothing, evidence({ capacity: null, owner: [{ text: owner, at: 60 }], waiting: { funnel: w, sale: s } })).waiting

  it('multiplies the owner’s numbers and nothing else', () => {
    // 10 × 40% × 25% × $12,000 = $12,000 a day.
    const w = waiting(funnel)!
    expect(w).toMatchObject({ stage: 'reached', enquiries: 10, per: 'day', before: [], after: [{ stage: 'closed', share: 0.25 }], sale: 12000, days: 5 })
    expect(w.lost).toBeCloseTo(0.4)
    expect(w.amount.day).toBeCloseTo(12000)
    expect(w.amount.week).toBeCloseTo(60000)
    expect(w.amount.month).toBeCloseTo(260000)
    expect(w.source).toBe('Call 01:00: “Ten calls a day”. Call 01:00: “five days a week”. Call 01:00: “We get back to 60%”. Call 01:00: “one in four of those buys”. Call 01:00: “A roof is about twelve grand”')
  })

  it('is left out when any number is missing or is not the one in its quote', () => {
    for (const key of ['enquiries', 'workdays', 'reached', 'closed'] as const) expect(waiting({ ...funnel, [key]: undefined }), key).toBeUndefined()
    expect(waiting({ ...funnel, enquiries: { ...funnel.enquiries, value: 12 } })).toBeUndefined()
    expect(waiting({ ...funnel, closed: said(0.3, 'one in four of those buys') })).toBeUndefined()
    expect(waiting(funnel, said(15000, 'A roof is about twelve grand'))).toBeUndefined()
    expect(waiting(funnel, sale, 'Ten calls a day.')).toBeUndefined()
    // Nobody is lost before the sale.
    expect(waiting({ ...funnel, reached: said(1, 'We get back to everyone') })).toBeUndefined()
  })

  it('gives no day until they say how many days they are open', () => {
    const monthly = { ...funnel, enquiries: { ...said(50, 'fifty calls a month'), per: 'month' as const }, workdays: undefined }
    // 50 × 40% × 25% × $12,000 = $60,000 a month.
    expect(waiting(monthly)!.amount).toEqual({ day: null, week: expect.closeTo(13846.15, 1), month: expect.closeTo(60000) })
    expect(waiting({ ...funnel, workdays: said(6, 'Monday to Saturday') })!.days).toBe(6)
  })

  it('says when a number is from an earlier call', () => {
    expect(waiting({ ...funnel, reached: said(0.6, 'we answer six in ten', 0) })!.source).toContain('An earlier call: “we answer six in ten”')
  })

  it('reads prices said in thousands', () => {
    const at = (value: number, quote: string) => waiting(funnel, said(value, quote), quote)?.sale
    expect(at(4500, 'four thousand five hundred')).toBe(4500)
    expect(at(12000, '$12k')).toBe(12000)
    expect(at(1200, 'twelve hundred')).toBe(1200)
    expect(at(8000, '$8,000 a job')).toBe(8000)
  })
})

describe('the page', () => {
  it('gives the prospect no sources and no hidden parts', () => {
    const seen = forProspect(checkBlocks(all, evidence()), ['people'])
    expect(Object.keys(seen)).toEqual(['goal', 'capacity', 'leak', 'compare', 'tryIt', 'leftOut', 'questions', 'steps'])
    expect(JSON.stringify(seen)).not.toMatch(/source|Call \d|https:/)
  })

  it('works out a month and the week a price adds up from their own numbers', () => {
    const c = { worth: 210, unit }
    expect(filledMonthly(c, 4)).toBe(3640)
    expect(weekItAddsUp(c, 4, 5400)).toBe(7)
    expect(weekItAddsUp(c, 4, 3000)).toBe(4)
    // $840 a week, less $497 a month.
    expect(weekItAddsUp(c, 4, 3000, 497)).toBe(5)
    expect(weekItAddsUp(c, 4, 3000, 4000)).toBeNull()
    expect(weekItAddsUp(c, 0, 3000)).toBeNull()
    expect(weekItAddsUp({ ...c, worth: null }, 4, 3000)).toBeNull()
    expect(filledMonthly({ worth: 210, unit: { ...unit, per: 'once' } }, 4)).toBeNull()
  })

  it('keeps only the chosen lines, with the ones on offer', () => {
    const lines = [{ serviceId: 'a', name: 'A', price: 100 }, { serviceId: 'b', name: 'B', price: 50 }]
    const page: FollowUpPage = { version: 1, headline: '', intro: '', sections: [], lines, total: 150, from: '', to: { name: '', company: '' } }
    expect(keepLines(page, ['b', 'zzz'])).toMatchObject({ total: 50, lines: [{ serviceId: 'b' }], offered: lines })
    expect(keepLines(page, ['a', 'b'])).toBe(page)
    expect(keepLines(page, ['zzz'])).toBeNull()
  })

  it("compares a saved report's business by the kind it found", () => {
    expect(reportComparisons({ industry: 'HVAC', variant: 'New System Installs' }).map((c) => c.id)).toEqual(['calls-booked', 'installs-closed'])
    expect(reportComparisons({ industry: 'HVAC', variant: null }).map((c) => c.id)).toEqual(['calls-booked'])
    expect(reportComparisons({ industry: null })).toEqual([])
  })
})

describe('withKeeps', () => {
  it("shows the agency's answers word for word, in one order, and leaves out what it did not answer", () => {
    const answers = { cancel: 'Any time.\nIt costs $0, no notice.', accounts: '  Yours.' }
    const blocks = withKeeps({ goal: { quote: 'Full crews', source: 's' } }, answers)
    expect(forProspect(blocks)).toEqual({
      goal: { quote: 'Full crews' },
      keeps: [
        { question: 'Whose Name Are The Accounts In?', answer: '  Yours.' },
        { question: 'How Do You Cancel?', answer: 'Any time.\nIt costs $0, no notice.' },
      ],
    })
    expect(forProspect(blocks, ['keeps'])).not.toHaveProperty('keeps')
    expect(blockSources(blocks).find((b) => b.key === 'keeps')).toMatchObject({ name: 'What The Client Keeps' })
  })

  it('has no such part without an answer, even where an old one was', () => {
    expect(withKeeps(withKeeps({}, { data: 'As a file' }), {})).toEqual({})
  })
})
