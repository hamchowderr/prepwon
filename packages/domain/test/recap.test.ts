import { describe, expect, it } from 'vitest'
import { applyExtraction, type CallState, type Extraction, heardLast, type Line, newCall, openingLines, prospectView, recapLines, repView } from '../src/index.ts'

const line = (text: string, at: number): Line => ({ speaker: 'Dana', text, at, rep: false })
const heard = (x: Partial<Extraction> = {}): Extraction => ({ numbers: [], checks: [], goal: null, gap: null, moneyQuestion: null, pushbacks: [], step: 0, askNext: { question: 'What is the goal?', reason: '', alternates: [] }, ...x })
const said = (value: number, at: number) => ({ value, quote: 'x', at })
const last: Partial<CallState> = {
  problem: { quote: 'We miss a lot of calls.', at: 30 },
  said: { leads: said(720, 40), sale: said(9000, 50) },
  funnel: { enquiries: { ...said(60, 40), per: 'month' } },
}
const lines = recapLines(heardLast(last, null, ['We send a plan.', 'Dana asks her partner']))

describe('the recap of the last call', () => {
  it('says the problem, the numbers and what was agreed, then asks what changed', () => {
    expect(lines.map((l) => l.line)).toEqual([
      'Last time I heard this: ‘We miss a lot of calls.’',
      'These are the numbers I wrote down: 60 enquiries a month, an average sale of $9,000.',
      'And this is what we agreed: We send a plan; Dana asks her partner.',
      'Is that still right, or has anything changed since then?',
    ])
  })

  it('uses only what was said on that call', () => {
    // At 0 a number was there before anyone spoke; a count noted by phone comes with its funnel entry at 0 too.
    const carried = { said: { leads: said(720, 0), sale: said(9000, 50) }, funnel: { enquiries: { ...said(60, 0), per: 'month' as const } } }
    expect(heardLast(carried, null, []).numbers).toEqual([{ key: 'sale', value: 9000, per: null }])
    expect(heardLast(null, { example: 'Last Tuesday a leak went elsewhere' }, []).problem).toBe('Last Tuesday a leak went elsewhere')
  })

  it('is empty when there was no earlier call, or it left nothing', () => {
    expect([recapLines(undefined), recapLines(heardLast(null, null, []))]).toEqual([[], []])
    expect(repView(newCall({ opening: openingLines() }), [], null)).toMatchObject({ recap: null, opening: openingLines() })
  })

  it('takes the place of the opening until the call moves on, and never reaches the prospect', () => {
    const s: CallState = { ...newCall({ opening: openingLines(), recap: lines }), said: { leads: said(720, 0) } }
    expect(repView(s, [], null)).toMatchObject({ recap: lines, opening: null })
    expect(JSON.stringify(prospectView({ ...s, showMath: true, showBetter: true }))).not.toMatch(/miss a lot|agreed|recap/)

    const talked = { ...s, transcript: [line('It is more like 80 a month now.', 20)] }
    const after = applyExtraction(talked, heard({ numbers: [{ lever: 'leads', value: 80, per: 'month', quote: 'more like 80 a month now' }] }), 1)
    expect(after.said.leads).toEqual({ value: 960, quote: 'more like 80 a month now', at: 20 })
    expect(repView(after, [], null)).toMatchObject({ recap: null, opening: null })
    expect(heardLast(after, null, []).numbers).toEqual([{ key: 'leads', value: 80, per: 'month' }])
  })
})
