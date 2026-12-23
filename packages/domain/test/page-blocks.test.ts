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
  ownerTurns,
  ownerTurnsFrom,
  type ProposedBlocks,
  reportComparisons,
  sharesIn,
  weekItAddsUp,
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
  comparisons: comparisonsFor('dental', null),
  putsOff: ['Being sold to'],
  openQuestions: ['Does online booking work with their system?'],
  nextSteps: [{ step: 'Check the booking system together', when: 'Thursday' }],
  services: ['Rebooking Reminders'],
  ...over,
})
const nothing: ProposedBlocks = { goalQuote: null, leak: null, comparisons: [], people: [], leftOut: [], questions: [], steps: [] }
const all: ProposedBlocks = {
  goalQuote: 'I want the two chairs I have full first',
  leak: { quote: LEAVES, share: 0.25, what: 'finish a cleaning and leave without the next one booked' },
  comparisons: [{ id: 'rebooked', share: 0.75, quote: LEAVES }],
  people: [{ role: 'office', scene: 'pile', who: 'Front Desk', quote: 'my front desk spends the day on phone tag', stops: 'Phone tag', starts: 'One short list' }],
  leftOut: [
    { name: 'An AI On Your Phones', why: 'Your desk already does this well.', putsOff: null, quote: 'No robots on my phones' },
    { name: 'More Ads', why: 'Keep the people you have first.', putsOff: 0, quote: null },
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
    expect(b.questions).toEqual([{ question: 'Will this work with our system?', answer: null, source: 'Left open in the call notes: Does online booking work with their system?' }])
    expect(b.steps).toMatchObject([{ when: 'Thursday', title: 'We check your booking system' }])
    expect(blockSources(b).map((s) => s.key)).toEqual(['goal', 'capacity', 'leak', 'compare', 'people', 'leftOut', 'questions', 'steps'])
  })

  it('drops anything whose quote the owner never said', () => {
    const b = checkBlocks(all, evidence({ owner: [{ text: 'Hello.', at: 1 }], capacity: null, openQuestions: [], nextSteps: [], putsOff: [] }))
    expect(b).toEqual({})
    expect(checkBlocks(nothing, evidence({ capacity: null }))).toEqual({})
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

  it('drops a comparison with no published number', () => {
    expect(checkBlocks({ ...all, comparisons: [{ id: 'made-up', share: 0.75, quote: LEAVES }] }, evidence()).compare).toBeUndefined()
    expect(checkBlocks(all, evidence({ comparisons: [] })).compare).toBeUndefined()
  })

  it('never leaves out a service that is on the page, and drops amounts from the words', () => {
    const b = checkBlocks(
      { ...all, leftOut: [{ name: 'rebooking reminders', why: 'No.', putsOff: 0, quote: null }, { name: 'More Ads', why: 'Not yet. It costs $4,000 a month.', putsOff: 0, quote: null }] },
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

describe('the page', () => {
  it('gives the prospect no sources and no hidden parts', () => {
    const seen = forProspect(checkBlocks(all, evidence()), ['people'])
    expect(Object.keys(seen)).toEqual(['goal', 'capacity', 'leak', 'compare', 'leftOut', 'questions', 'steps'])
    expect(JSON.stringify(seen)).not.toMatch(/source|Call \d|https:/)
  })

  it('works out a month and the week a price adds up from their own numbers', () => {
    const c = { worth: 210, unit }
    expect(filledMonthly(c, 4)).toBe(3640)
    expect(weekItAddsUp(c, 4, 5400)).toBe(7)
    expect(weekItAddsUp(c, 4, 3000)).toBe(4)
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
