import { describe, expect, it } from 'vitest'
import { applyExtraction, type CallState, type Extraction, type Line, newCall, prospectView, REAL_EXAMPLE, type Report, reportQuestions, repView, TRIED_BEFORE, WHO_ELSE, withoutAnswered } from '../src/index.ts'

const line = (rep: boolean, text: string, at: number): Line => ({ speaker: rep ? 'Sam' : 'Dana', text, at, rep })
const lines = [line(false, 'We miss a lot of calls. Last Tuesday a leak went to someone else.', 14), line(true, 'Did you try anything?', 20), line(false, 'We paid an answering service and they got the addresses wrong.', 26)]
const heard = (over: Partial<Extraction> = {}): Extraction => ({ numbers: [], checks: [], goal: null, gap: null, moneyQuestion: null, pushbacks: [], step: 2, askNext: { question: 'Who answers after five?', reason: '', alternates: [] }, ...over })
const call = (over: Partial<CallState> = {}): CallState => ({ ...newCall({ repName: 'Sam', prospect: 'Dana' }), transcript: lines, showMath: true, ...over })
const ask = (s: CallState) => repView(s, [], null).askNow
const problem = 'We miss a lot of calls'
const example = 'Last Tuesday a leak went to someone else'
const gap = { lever: 'conv' as const, evidence: 'Calls ring out.' }
const tried = 'We paid an answering service and they got the addresses wrong'

describe('what they tried before', () => {
  it('is asked once a problem is named, after one real time it happened', () => {
    expect(ask(applyExtraction(call(), heard(), 1))).toBeNull()
    expect(ask(applyExtraction(call(), heard({ problem }), 1))).toEqual(REAL_EXAMPLE)
    expect(ask(applyExtraction(call(), heard({ problem, example }), 1))).toEqual(TRIED_BEFORE)
    expect(ask(applyExtraction(call(), heard({ gap }), 1))).toEqual(TRIED_BEFORE)
  })

  it('is kept in their words and never asked again', () => {
    const s = applyExtraction(applyExtraction(call(), heard({ gap }), 1), heard({ tried }), 3)
    expect(s.tried).toEqual({ quote: tried, at: 26 })
    expect(ask(applyExtraction(s, heard({ gap }), 3))).toBeNull()
    // Said before anyone asked, it counts the same.
    expect(ask(applyExtraction(call(), heard({ gap, tried }), 3))).toBeNull()
  })

  it('drops an answer the owner did not say', () => {
    for (const quote of ['We hired a receptionist', 'Did you try anything']) {
      const s = applyExtraction(call(), heard({ gap, tried: quote }), 3)
      expect(s.tried, quote).toBeNull()
      expect(ask(s)).toEqual(TRIED_BEFORE)
    }
  })

  it('gives way once it was asked, or a fix is picked', () => {
    expect(ask(call({ step: 2, gap, transcript: [...lines, line(true, TRIED_BEFORE.ask, 30)] }))).toBeNull()
    expect(ask(call({ step: 3, gap }))).toEqual(WHO_ELSE)
    // With a fix picked, how the plan sounds is what is left to ask.
    expect(ask(call({ step: 2, gap, fix: { quote: 'Start with the calls', at: 40 } }))).not.toEqual(TRIED_BEFORE)
  })

  it('opens a call saved before it was heard, and never reaches the prospect', () => {
    const { tried: _t, ...old } = call()
    const s = applyExtraction(old, heard({ gap, tried }), 3)
    expect(repView(s, [], null).tried).toEqual({ quote: tried, at: 26 })
    expect(JSON.stringify(prospectView({ ...s, showBetter: true }))).not.toMatch(/answering service|tried/)
  })

  it('leaves the next report once it was answered', () => {
    const report = { problems: [], tried: TRIED_BEFORE } as unknown as Report
    expect(reportQuestions(report)).toEqual([TRIED_BEFORE.ask])
    const left = (question: string) => withoutAnswered(report, { numbers: [], answered: [{ question, answer: tried }], settled: [] }).tried
    expect([left(TRIED_BEFORE.ask), left('Another?')]).toEqual([null, TRIED_BEFORE])
  })
})
