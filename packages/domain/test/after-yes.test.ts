import { describe, expect, it } from 'vitest'
import { AFTER_YES, applyExtraction, type CallState, type Extraction, type Line, newCall, prospectView, repView, stepLines, type YesStep } from '../src/index.ts'

const line = (rep: boolean, text: string, at: number): Line => ({ speaker: rep ? 'Sam' : 'Dana', text, at, rep })
const lines = [line(true, AFTER_YES.ask, 10), line(false, 'Our lawyer reads the contract first. Then accounting sends a purchase order.', 14), line(true, 'So your board votes on it?', 20), line(false, 'No, nothing else.', 24)]
const heard = (afterYes: YesStep[] | undefined, step = 4): Extraction => ({ numbers: [], checks: [], goal: null, gap: null, moneyQuestion: null, pushbacks: [], afterYes, step, askNext: { question: 'Thursday?', reason: '', alternates: [] } })
const call = (): CallState => ({ ...newCall({ repName: 'Sam', prospect: 'Dana' }), transcript: lines, showMath: true, decider: { role: null, quote: 'just me', at: 1 } })
const review = { step: 'contract review', who: null, quote: 'Our lawyer reads the contract first' }
const nothing = { step: null, who: null, quote: 'nothing else' }
const now = (s: CallState) => repView(s, [], null).askNow

describe('the steps after the yes on a live call', () => {
  it('are asked for before the next step, once who decides is known', () => {
    expect(now(applyExtraction(call(), heard([], 3), 4))).toBeNull()
    expect(now(applyExtraction(call(), heard([], 4), 4))).toEqual(AFTER_YES)
    // They asked what it costs, so a price is on the table.
    expect(now({ ...call(), step: 3, moneyQuestion: { text: 'What does it cost?', at: 5 } })).toEqual(AFTER_YES)
    expect(now({ ...call(), step: 4, decider: null })).not.toEqual(AFTER_YES)
    expect(now({ ...call(), step: 4, nextStep: { quote: 'Thursday at two', at: 30 } })).toBeNull()
  })

  it('are kept with who handles them, each once, and never asked for again', () => {
    let s = applyExtraction(call(), heard([review]), 2)
    s = applyExtraction(s, heard([{ ...review, step: 'Contract Review', who: 'their lawyer' }, { step: 'purchase order', who: 'accounting', quote: 'accounting sends a purchase order' }, nothing]), 4)
    expect(stepLines(s.afterYes)).toEqual(['Contract review (their lawyer)', 'Purchase order (accounting)'])
    expect(now(s)).toBeNull()
  })

  it('count as answered when nothing is needed, until a step is named', () => {
    const s = applyExtraction(call(), heard([nothing]), 4)
    expect(now(s)).toBeNull()
    expect(stepLines(s.afterYes)).toEqual([])
    expect(applyExtraction(s, heard([review]), 4).afterYes).toEqual([review])
  })

  it('drops a step the owner did not say', () => {
    const s = applyExtraction(call(), heard([{ step: 'board vote', who: null, quote: 'your board votes on it' }]), 4)
    expect(s.afterYes).toEqual([])
    expect(now(s)).toEqual(AFTER_YES)
  })

  it('opens a call saved before they were heard, and never reach the prospect', () => {
    const { afterYes: _, ...old } = call()
    expect(applyExtraction(old, heard(undefined), 4).afterYes).toEqual([])
    expect(JSON.stringify(prospectView(applyExtraction(old, heard([review]), 4)))).not.toMatch(/contract|before we can start/)
    expect(stepLines(undefined)).toEqual([])
  })
})
