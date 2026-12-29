import { describe, expect, it } from 'vitest'
import { applyExtraction, type CallState, type Extraction, type Line, newCall, OPENING_SECONDS, openingLines, prospectView, repView } from '../src/index.ts'

const line = (text: string, at: number, rep = false): Line => ({ speaker: rep ? 'Sam' : 'Dana', text, at, rep })
const heard = (x: Partial<Extraction> = {}): Extraction => ({ numbers: [], checks: [], goal: null, gap: null, moneyQuestion: null, pushbacks: [], step: 0, askNext: { question: 'What is the goal?', reason: '', alternates: [] }, ...x })
const call = (...transcript: Line[]): CallState => ({ ...newCall({ opening: openingLines() }), transcript })
const shown = (s: CallState) => repView(s, [], null).opening?.map((l) => l.key) ?? null
const all = ['purpose', 'pen', 'booked']

describe('the opening of a live call', () => {
  it("puts the company's own line in place of the standard one, and leaves the others", () => {
    const own = openingLines({ booked: 'What was going on?', pen: '' })
    expect(own.map((l) => l.line)).toEqual([openingLines()[0]!.line, openingLines()[1]!.line, 'What was going on?'])
  })

  it('shows before anyone speaks and through the small talk', () => {
    expect(shown(call())).toEqual(all)
    const s = call(line('Hi Dana, how is the weather?', 3, true), line('Pouring.', 6))
    expect(shown(applyExtraction(s, heard(), 2))).toEqual(all)
  })

  it('goes away once the call moves on', () => {
    const s = call(line('We want a second crew. We get 50 calls a month.', 40))
    expect(shown(applyExtraction(s, heard({ step: 1 }), 1))).toBeNull()
    expect(shown(applyExtraction(s, heard({ goal: { amount: null, why: 'a second crew' } }), 1))).toBeNull()
    expect(shown(applyExtraction(s, heard({ numbers: [{ lever: 'leads', value: 50, per: 'month', quote: 'We get 50 calls a month' }] }), 1))).toBeNull()
  })

  it('goes away after the opening minutes even when nothing was understood', () => {
    expect(shown(call(line('Hello', 30), line('So, yes.', 30 + OPENING_SECONDS)))).toEqual(all)
    expect(shown(call(line('Hello', 30), line('So, yes.', 31 + OPENING_SECONDS)))).toBeNull()
  })

  it('still shows when an earlier call gave numbers', () => {
    expect(shown({ ...call(), said: { leads: { value: 600, quote: '50 a month', at: 0 } } })).toEqual(all)
  })

  it('shows nothing on a call saved before the lines were kept, and never reaches the prospect', () => {
    const { opening: _, ...old } = call()
    expect(shown(old)).toBeNull()
    expect(JSON.stringify(prospectView({ ...call(), showMath: true }))).not.toMatch(/pen and paper|made you book/)
  })
})
