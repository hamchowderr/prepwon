import { describe, expect, it } from 'vitest'
import { applyExtraction, type CallState, type Extraction, type HeardDecider, type Line, newCall, prospectView, repView, WHO_ELSE } from '../src/index.ts'

const line = (rep: boolean, text: string, at: number): Line => ({ speaker: rep ? 'Sam' : 'Dana', text, at, rep })
const lines = [line(true, WHO_ELSE.ask, 10), line(false, 'My brother, he owns half.', 14), line(true, 'So your accountant decides?', 20), line(false, 'In the end it is up to me.', 24)]
const heard = (decider: HeardDecider | null, step = 3): Extraction => ({ numbers: [], checks: [], goal: null, gap: null, moneyQuestion: null, pushbacks: [], decider, step, askNext: { question: 'Thursday?', reason: '', alternates: [] } })
const call = (): CallState => ({ ...newCall({ repName: 'Sam', prospect: 'Dana' }), transcript: lines, showMath: true })
const brother = { role: 'brother', quote: 'My brother, he owns half' }

describe('who else decides on a live call', () => {
  it('is suggested once the fix is being picked, and not before', () => {
    expect(repView(applyExtraction(call(), heard(null, 2), 4), [], null).askNow).toBeNull()
    expect(repView(applyExtraction(call(), heard(null, 3), 4), [], null).askNow).toEqual(WHO_ELSE)
  })

  it('is kept in their words and never suggested again', () => {
    let s = applyExtraction(call(), heard(brother), 2)
    expect(s.decider).toEqual({ ...brother, at: 14 })
    s = applyExtraction(s, heard(null, 4), 4)
    expect(repView(s, [], null).decider).toMatchObject({ role: 'brother' })
    expect(repView(s, [], null).askNow).not.toEqual(WHO_ELSE)
  })

  it('counts as answered when nobody else does, or when a pushback names someone', () => {
    const alone = applyExtraction(call(), heard({ role: null, quote: 'it is up to me' }), 4)
    expect(alone.decider?.role).toBeNull()
    expect(repView(alone, [], null).askNow).toBeNull()
    expect(repView({ ...call(), step: 3, pushbacks: [{ kind: 'decider', quote: 'ask my brother', at: 5 }] }, [], null).askNow).toBeNull()
  })

  it('drops words the owner did not say, and keeps a named person over a later "up to me"', () => {
    expect(applyExtraction(call(), heard({ role: 'accountant', quote: 'your accountant decides' }), 4).decider).toBeNull()
    const s = applyExtraction(call(), heard(brother), 4)
    expect(applyExtraction(s, heard({ role: null, quote: 'it is up to me' }), 4).decider?.role).toBe('brother')
  })

  it('opens a call saved before it was heard, and never reaches the prospect', () => {
    const { decider: _, ...old } = call()
    expect(applyExtraction(old, heard(null), 4).decider).toBeNull()
    expect(JSON.stringify(prospectView(applyExtraction(old, heard(brother), 4)))).not.toMatch(/brother|say in a decision/)
  })
})
