import { describe, expect, it } from 'vitest'
import { applyExtraction, type CallState, capacitySums, type CapacityUnit, type Extraction, newCall, prospectView, repView, saidCapacity, wasSaid } from '../src/index.ts'

const cleaning: CapacityUnit = { one: 'cleaning', many: 'cleanings', per: 'week' }
const heard = (numbers: Extraction['numbers']): Extraction => ({ numbers, checks: [], goal: null, gap: null, moneyQuestion: null, pushbacks: [], step: 0, askNext: { question: 'Next?', reason: 'Why', alternates: [] } })
const call = (...texts: [string, boolean][]): CallState => ({
  ...newCall({ prospect: 'Dana', unit: cleaning }),
  transcript: texts.map(([text, rep], i) => ({ speaker: rep ? 'Sam' : 'Dana', text, at: i * 10, rep })),
})

describe('capacitySums', () => {
  it('works out what is taken, the empty share and a month of the empty ones', () => {
    expect(capacitySums({ room: 80, empty: 14, worth: 210 }, cleaning)).toEqual({ room: 80, empty: 14, taken: 66, share: 0.175, monthly: 12_740 })
  })
  it('gives no money without a worth, or for what does not repeat each week', () => {
    expect(capacitySums({ room: 80, empty: 14 }, cleaning)?.monthly).toBeNull()
    expect(capacitySums({ room: 300, empty: 20, worth: 150 }, { one: 'door', many: 'doors', per: 'once' })?.monthly).toBeNull()
  })
  it('is null with a number missing or numbers that disagree', () => {
    for (const v of [{}, { room: 80 }, { empty: 14 }, { room: 10, empty: 14 }]) expect(capacitySums(v)).toBeNull()
    expect(capacitySums({ room: 80, empty: 0, worth: 210 })).toMatchObject({ taken: 80, monthly: 0 })
  })
})

describe('wasSaid', () => {
  it('ignores case and punctuation, and needs whole words in order', () => {
    expect(wasSaid('fourteen, maybe', ['Fourteen maybe. Out of eighty.'])).toBe(true)
    expect(wasSaid('out of eighty', ['Fourteen maybe, out', 'of eighty.'])).toBe(true)
    expect(wasSaid('teen maybe', ['Fourteen maybe.'])).toBe(false)
    expect(wasSaid('fourteen of eighty', ['Fourteen maybe, out of eighty.'])).toBe(false)
    expect(wasSaid(' ... ', ['Fourteen.'])).toBe(false)
  })
})

describe('capacity on a call', () => {
  const s = call(['Is it ninety a week?', true], ['Eighty slots a week, about fourteen are empty.', false])

  it('keeps a number with its quote only when the prospect said the words', () => {
    const after = applyExtraction(s, heard([
      { lever: 'room', value: 80, quote: 'Eighty slots a week' },
      { lever: 'empty', value: 14, quote: 'about fourteen are empty' },
      { lever: 'worth', value: 210, quote: 'a cleaning is 210' },
    ]), 2)
    expect(after.capacity).toEqual({ room: { value: 80, quote: 'Eighty slots a week', at: 10 }, empty: { value: 14, quote: 'about fourteen are empty', at: 10 } })
    expect(after.said).toEqual({})
    // The rep's own guess is not theirs.
    expect(applyExtraction(s, heard([{ lever: 'room', value: 90, quote: 'ninety a week' }]), 2).capacity).toEqual({})
    expect(saidCapacity(after)).toEqual({ room: 80, empty: 14 })
  })

  it('shows the rep what is said and what to ask, and never guesses', () => {
    const v = repView(applyExtraction(s, heard([{ lever: 'room', value: 80, quote: 'Eighty slots a week' }]), 2), [], null)
    expect(v.capacity).toEqual({ unit: cleaning, rows: [{ key: 'room', value: 80 }, { key: 'empty', value: null }, { key: 'worth', value: null }], sums: null })
  })

  it('is left out when no industry is known and nothing was said, and for calls saved before it existed', () => {
    const { capacity: _c, unit: _u, ...old } = s
    expect(repView(old, [], null).capacity).toBeNull()
    expect(applyExtraction(old, heard([{ lever: 'room', value: 80, quote: 'eighty slots a week' }]), 2).capacity?.room?.value).toBe(80)
  })

  it("stays off the prospect's live screen", () => {
    expect(prospectView({ ...s, showMath: true })).not.toHaveProperty('capacity')
  })
})
