import { describe, expect, it } from 'vitest'
import { applyExtraction, type CallState, type Extraction, type Line, newCall, prospectView, REAL_EXAMPLE, repView, WHO_ELSE } from '../src/index.ts'

const line = (rep: boolean, text: string, at: number): Line => ({ speaker: rep ? 'Sam' : 'Dana', text, at, rep })
const lines = [line(true, 'So people give up on you?', 10), line(false, 'We miss a lot of calls.', 14), line(true, REAL_EXAMPLE.ask, 20), line(false, 'Last Tuesday. A lady rang about a leak, and we called back at six.', 26)]
const heard = (over: Partial<Extraction>): Extraction => ({ numbers: [], checks: [], goal: null, gap: null, moneyQuestion: null, pushbacks: [], step: 2, askNext: { question: 'Who answers after five?', reason: '', alternates: [] }, ...over })
const call = (): CallState => ({ ...newCall({ repName: 'Sam', prospect: 'Dana' }), transcript: lines, showMath: true, tried: { quote: 'An answering service', at: 0 } })
const problem = 'We miss a lot of calls'
const example = 'A lady rang about a leak, and we called back at six'

describe('a real example on a live call', () => {
  it('is asked for once a problem is told in general terms', () => {
    expect(repView(applyExtraction(call(), heard({}), 2), [], null).askNow).toBeNull()
    const s = applyExtraction(call(), heard({ problem }), 2)
    expect(s.problem).toEqual({ quote: problem, at: 14 })
    expect(repView(s, [], null).askNow).toEqual(REAL_EXAMPLE)
  })

  it('is kept in the owner’s words and not asked for again', () => {
    let s = applyExtraction(applyExtraction(call(), heard({ problem }), 2), heard({ example }), 4)
    expect(s.example).toEqual({ quote: example, at: 26 })
    s = applyExtraction(s, heard({ problem: 'we called back at six' }), 4)
    expect(repView(s, [], null)).toMatchObject({ askNow: null, problem: { quote: problem }, example: { quote: example } })
    // Told before anyone asked, it counts the same.
    expect(repView(applyExtraction(call(), heard({ problem, example }), 4), [], null).askNow).toBeNull()
  })

  it('drops words the owner did not say', () => {
    const s = applyExtraction(call(), heard({ problem: 'people give up on you', example: 'Last Friday we lost a roof' }), 4)
    expect([s.problem, s.example]).toEqual([null, null])
  })

  it('gives way once the fix is being picked', () => {
    expect(repView(applyExtraction(call(), heard({ problem, step: 3 }), 2), [], null).askNow).toEqual(WHO_ELSE)
  })

  it('opens a call saved before it was heard, and never reaches the prospect', () => {
    const { problem: _p, example: _e, ...old } = call()
    expect(applyExtraction(old, heard({}), 4)).toMatchObject({ problem: null, example: null })
    expect(JSON.stringify(prospectView(applyExtraction(old, heard({ problem, example }), 4)))).not.toMatch(/miss a lot|leak|last time/)
  })
})
