import { describe, expect, it } from 'vitest'
import { applyExtraction, type CallState, type Extraction, funnelGap, funnelToAsk, newCall, prospectView, repView, restate, type SaidFunnel } from '../src/index.ts'

const x = (over: Partial<Extraction>): Extraction => ({ numbers: [], checks: [], goal: null, gap: null, moneyQuestion: null, pushbacks: [], step: 2, askNext: { question: 'Next?', reason: '', alternates: [] }, ...over })
const call = (...words: string[]): CallState => ({ ...newCall(), transcript: words.map((text, at) => ({ speaker: 'Dana', text, at, rep: false })) })
const n = (value: number) => ({ value, quote: 'q', at: 0 })
const day: SaidFunnel = { enquiries: { ...n(10), per: 'day' }, workdays: n(6), reached: n(0.3), closed: n(0.2) }

describe('hearing the funnel', () => {
  it('turns a count into a year in code, and works a daily one out again once the days are said', () => {
    const s = applyExtraction(call('Ten a day', 'We open six days'), x({ numbers: [{ lever: 'leads', value: 10, per: 'day', quote: 'ten a day' }] }), 1)
    expect(s.said.leads!.value).toBeCloseTo(2600)
    const later = applyExtraction(s, x({ numbers: [{ lever: 'workdays', value: 6, quote: 'six days' }] }), 2)
    expect(later.said.leads!.value).toBeCloseTo(3120)
    expect(later.funnel!.enquiries).toEqual({ value: 10, per: 'day', quote: 'ten a day', at: 0 })
  })

  it('drops a share or a check whose words are not in the call, and one the rep said', () => {
    const s = call('We get back to a third')
    s.transcript.push({ speaker: 'Sam', text: 'So half of them book?', at: 3, rep: true })
    const after = applyExtraction(s, x({
      numbers: [{ lever: 'reached', value: 0.33, quote: 'a third' }, { lever: 'closed', value: 0.2, quote: 'one in five' }, { lever: 'booked', value: 0.5, quote: 'half of them book' }],
      checks: [{ check: 'books', yes: true, quote: 'they book online' }],
    }), 2)
    expect(Object.keys(after.funnel!)).toEqual(['reached'])
    expect(after.checks).toEqual({})
  })

  it('reads a call saved before the funnel was heard', () => {
    const { funnel: _f, checks: _c, ...old } = call('Hello')
    expect(repView(old, [], null)).toMatchObject({ funnel: null, checks: [], urgency: null })
    expect(prospectView({ ...old, showMath: true }).funnel).toEqual([])
    expect(applyExtraction(old, x({}), 1).funnel).toEqual({})
  })
})

describe('asking and saying back', () => {
  it('asks in the order an enquiry travels, and for the days only on a daily count', () => {
    expect(funnelToAsk({}, false)).toEqual(['enquiries', 'reached', 'booked', 'showed', 'closed', 'sale'])
    expect(funnelToAsk({ enquiries: { ...n(10), per: 'day' }, reached: n(0.3) }, true)).toEqual(['workdays', 'booked', 'showed', 'closed'])
  })

  it('says their numbers back, and nothing before there is a share', () => {
    expect(restate(day)).toBe('So about 10 a day, you get back to about 30%, and about 20% of those buy?')
    expect(restate({ enquiries: day.enquiries, closed: n(0.2) })).toBe('So about 10 a day, and about 20% buy?')
    expect(restate({ enquiries: day.enquiries })).toBeNull()
  })
})

describe('the gap', () => {
  it('waits for enquiries, reached and closed, and counts sales until they say what one is worth', () => {
    for (const k of ['enquiries', 'reached', 'closed'] as const) expect(funnelGap({ ...day, [k]: undefined }, 100)).toBeNull()
    const g = funnelGap(day, null)!
    expect(g.lost.day).toBeCloseTo(7)
    expect(g.recovery.realistic).toMatchObject({ sales: { day: expect.closeTo(0.28) }, revenue: null })
    expect(g.say).toMatchObject({ sales: { day: expect.closeTo(0.14) }, revenue: null })
    expect(funnelGap({ ...day, workdays: undefined }, null)!.daysSaid).toBe(false)
  })

  it('picks the stage where winning people back brings the most, never who buys', () => {
    expect(funnelGap({ ...day, reached: n(0.9), showed: n(0.4) }, 100)!.stage).toBe('showed')
    expect(funnelGap({ ...day, reached: n(1), closed: n(0.05) }, 100)!.stage).toBe('reached')
  })

  it('gives the board one close rate out of the stages, unless they said it', () => {
    const conv = (s: CallState) => repView(s, [], null).board.find((b) => b.lever === 'conv')
    expect(conv({ ...newCall(), funnel: day })).toMatchObject({ value: expect.closeTo(0.06), said: true })
    expect(conv({ ...newCall(), funnel: day, said: { conv: n(0.1) } })).toMatchObject({ value: 0.1 })
    expect(conv({ ...newCall(), funnel: { closed: n(0.2) } })).toMatchObject({ value: null, said: false })
  })
})
