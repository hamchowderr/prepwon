import { describe, expect, it } from 'vitest'
import { applyExtraction, askNow, type CallState, type Extraction, type Line, newCall, PLAN_MISSING, PLAN_SCORE, prospectView, repView, SET_A_DAY, WHO_ELSE } from '../src/index.ts'

const line = (rep: boolean, text: string, at: number): Line => ({ speaker: rep ? 'Sam' : 'Dana', text, at, rep })
const lines = [line(true, 'Missed calls first?', 1), line(false, 'Yes, start there.', 5), line(false, 'A seven. My crew may not use it.', 9), line(true, 'It is three thousand to set up.', 13)]
const heard = (over: Partial<Extraction>): Extraction => ({ numbers: [], checks: [], goal: null, gap: null, moneyQuestion: null, pushbacks: [], step: 3, askNext: { question: 'When?', reason: '', alternates: [] }, ...over })
const call = (over: Partial<CallState> = {}): CallState => ({ ...newCall({ repName: 'Sam', prospect: 'Dana' }), transcript: lines, showMath: true, ...over })
const fix = 'Yes, start there'
const rating = { score: 7, quote: 'A seven' }

describe('the check before the price', () => {
  it('starts once a fix is agreed, asks for the score, then for what is missing', () => {
    expect(askNow(applyExtraction(call(), heard({}), 4))).toEqual(WHO_ELSE)
    let s = applyExtraction(call(), heard({ fix }), 4)
    expect(askNow(s)).toEqual(PLAN_SCORE)
    s = applyExtraction(s, heard({ rating }), 4)
    expect(askNow(s)).toEqual(PLAN_MISSING)
    s = applyExtraction(s, heard({ missing: 'My crew may not use it' }), 4)
    expect(askNow(s)).toEqual(WHO_ELSE)
    expect(repView(s, [], null)).toMatchObject({ rating, missing: { quote: 'My crew may not use it' } })
    // Answered once, it never comes back.
    expect(askNow(applyExtraction(s, heard({ fix }), 4))).toEqual(WHO_ELSE)
  })

  it('has nothing more to ask after a 10', () => {
    expect(askNow(applyExtraction(call(), heard({ fix, rating: { ...rating, score: 10 } }), 4))).toEqual(WHO_ELSE)
  })

  it('stops when the rep says the price, answered or not', () => {
    const price = 'three thousand to set up'
    expect(askNow(applyExtraction(call(), heard({ fix, price }), 4))).toEqual(WHO_ELSE)
    expect(askNow(applyExtraction(call(), heard({ fix, rating, price }), 4))).toEqual(WHO_ELSE)
  })

  it('gives way to setting a day when the time is nearly over', () => {
    expect(askNow(applyExtraction(call(), heard({ fix }), 4), 4)).toEqual(SET_A_DAY)
  })

  it('keeps only words the right side said, and a score out of 10', () => {
    const s = applyExtraction(call(), heard({ fix: 'Missed calls first', price: 'A seven', rating: { score: 7, quote: 'a solid eight' }, missing: 'three thousand' }), 4)
    expect(s).toMatchObject({ fix: null, price: null, rating: null, missing: null })
    expect(applyExtraction(call(), heard({ rating: { score: 70, quote: 'A seven' } }), 4).rating).toBeNull()
  })

  it('opens a call saved before it was asked, and never reaches the prospect', () => {
    const { fix: _f, price: _p, rating: _r, missing: _m, ...old } = call()
    expect(askNow({ ...old, step: 3 })).toEqual(WHO_ELSE)
    expect(JSON.stringify(prospectView(applyExtraction(old, heard({ fix, rating, missing: 'My crew may not use it' }), 4)))).not.toMatch(/seven|crew|start there|out of 10/)
  })
})
