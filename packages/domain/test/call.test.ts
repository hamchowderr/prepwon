import { describe, expect, it } from 'vitest'
import { applyExtraction, applySpeech, CALL_STEPS, type CallState, type Extraction, isRep, newCall, prospectView, repView, talkShare, type Offer, liftGain, type Values } from '../src/index.js'

const ask = { question: 'Next?', reason: 'Why', alternates: [] }
const x = (over: Partial<Extraction> = {}): Extraction => ({ numbers: [], goal: null, gap: null, moneyQuestion: null, step: 0, askNext: ask, ...over })
const withLines = (n: number): CallState => ({
  ...newCall({ repName: 'Sam Rivera', prospect: 'Dana' }),
  transcript: Array.from({ length: n }, (_, i) => ({ speaker: 'Dana', text: `line ${i}`, at: i * 10, rep: false })),
})

describe('applyExtraction', () => {
  it('keeps numbers in range, stamps when they were said, and drops misheard ones', () => {
    const s = applyExtraction(withLines(3), x({ numbers: [
      { lever: 'leads', value: 720, quote: '60 a month' },
      { lever: 'tx', value: 900, quote: 'rarely' },
      { lever: 'margin', value: 3, quote: '3' },
      { lever: 'conv', value: 0.2, quote: 'one in five' },
    ] }), 3)
    expect(s.said).toEqual({ leads: { value: 720, quote: '60 a month', at: 20 }, conv: { value: 0.2, quote: 'one in five', at: 20 } })
    expect(s.extractedTo).toBe(3)
  })

  it('never moves the step back, caps it, and keeps earlier goal parts and gap', () => {
    let s = applyExtraction(withLines(1), x({ step: 2, goal: { amount: 2e6, why: null }, gap: { lever: 'conv', evidence: 'voicemail' } }), 1)
    s = applyExtraction(s, x({ step: 0, goal: { amount: null, why: 'second crew' } }), 1)
    expect(s.step).toBe(2)
    expect(s.goal).toEqual({ amount: 2e6, why: 'second crew' })
    expect(s.gap?.lever).toBe('conv')
    expect(applyExtraction(s, x({ step: 99 }), 1).step).toBe(CALL_STEPS.length - 1)
  })

  it('clears an earlier error and records a money question', () => {
    const s = applyExtraction({ ...withLines(2), error: 'missed' }, x({ moneyQuestion: 'What is it worth?' }), 2)
    expect(s.error).toBeNull()
    expect(s.moneyQuestion).toEqual({ text: 'What is it worth?', at: 10 })
  })
})

describe('talk time', () => {
  it('closes turns on speech_off, ignores repeats, and counts open turns up to now', () => {
    let t = applySpeech({}, { participantId: 1, name: 'Sam Rivera', on: true, at: 0 })
    t = applySpeech(t, { participantId: 1, name: 'Sam Rivera', on: true, at: 5 })
    t = applySpeech(t, { participantId: 1, name: 'Sam Rivera', on: false, at: 10 })
    t = applySpeech(t, { participantId: 1, name: 'Sam Rivera', on: false, at: 12 })
    t = applySpeech(t, { participantId: 2, name: 'Dana', on: true, at: 10 })
    expect(talkShare(t, 'Sam Rivera', 40)).toEqual({ repPercent: 25, speakers: [{ name: 'Dana', seconds: 30, rep: false }, { name: 'Sam Rivera', seconds: 10, rep: true }] })
    expect(talkShare({}, 'Sam', 10)).toBeNull()
  })

  it('tells the rep by first name, or the host when the name is unknown', () => {
    expect(isRep({ name: 'Sam R.', isHost: false }, 'Sam Rivera')).toBe(true)
    expect(isRep({ name: 'Dana', isHost: true }, 'Sam Rivera')).toBe(false)
    expect(isRep({ name: 'Dana', isHost: true }, null)).toBe(true)
  })
})

describe('views', () => {
  const offers: Offer[] = [{ id: 'o1', name: 'Speed To Lead', lever: 'conv', price: 3000, value: (v) => liftGain(v, 'conv') }]
  const estimates: Values = { leads: 600, conv: 0.25, tx: 1, sale: 9000, margin: 0.3 }
  const s = applyExtraction(withLines(2), x({ numbers: [{ lever: 'leads', value: 720, quote: 'q' }], gap: { lever: 'conv', evidence: 'e' } }), 2)

  it('gives the rep offers on estimates until all five numbers are said', () => {
    const v = repView(s, offers, estimates)
    expect(v.estimated).toBe(true)
    expect(v.offers[0]).toMatchObject({ fit: 'strong', estimated: true, offer: { id: 'o1', price: 3000 } })
    expect(v.offers[0]!.value).toBeCloseTo(liftGain({ ...estimates, leads: 720 }, 'conv'))
    expect(v).not.toHaveProperty('extractedTo')
  })

  it('gives no money figures without estimates until all five are said', () => {
    expect(repView(s, offers, null).offers).toEqual([])
    expect(repView(s, offers, null).board.every((b) => b.gain === null)).toBe(true)
    const all = applyExtraction(s, x({ numbers: (['conv', 'tx', 'sale', 'margin'] as const).map((lever, i) => ({ lever, value: [0.2, 1, 6000, 0.25][i]!, quote: 'q' })) }), 2)
    const v = repView(all, offers, null)
    expect(v.estimated).toBe(false)
    expect(v.offers[0]!.value).toBeCloseTo(720 * 0.2 * 0.1 * 6000 * 0.25)
  })

  it('shows the prospect only what they said, and only while the math is on', () => {
    expect(prospectView(s)).toEqual({ prospect: 'Dana', showMath: false, said: {}, goal: null, gap: null })
    const on = prospectView({ ...s, showMath: true })
    expect(on.said).toEqual(s.said)
    expect(Object.keys(on).sort()).toEqual(['gap', 'goal', 'prospect', 'said', 'showMath'])
  })
})
