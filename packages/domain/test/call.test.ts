import { describe, expect, it } from 'vitest'
import { fixGain, applyExtraction, applySpeech, CALL_STEPS, type CallState, type Extraction, isRep, markSides, newCall, prospectView, repView, talkShare, type Offer, liftGain, type Values, whoSpoke } from '../src/index.ts'

const ask = { question: 'Next?', reason: 'Why', alternates: [] }
const x = (over: Partial<Extraction> = {}): Extraction => ({ numbers: [], checks: [], goal: null, gap: null, moneyQuestion: null, pushbacks: [], step: 0, askNext: ask, ...over })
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

  it('turns a share leaving each month into the share who stay a year, and keeps zero', () => {
    const s = applyExtraction(withLines(1), x({ numbers: [
      { lever: 'existing', value: 129, quote: '129 members' },
      { lever: 'leaveMonthly', value: 0.055, quote: 'five and a half percent a month' },
    ] }), 1)
    expect(s.said.existing?.value).toBe(129)
    expect(s.said.stay).toMatchObject({ quote: 'five and a half percent a month', at: 0 })
    expect(s.said.stay!.value).toBeCloseTo(0.507, 3)
    expect(s.said).not.toHaveProperty('leaveMonthly')
    expect(applyExtraction(s, x({ numbers: [{ lever: 'stay', value: 0, quote: 'none' }] }), 1).said.stay!.value).toBe(0)
    expect(applyExtraction(s, x({ numbers: [{ lever: 'stay', value: 80, quote: '80' }] }), 1).said.stay!.value).toBeCloseTo(0.507, 3)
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

  it('marks the rep side of a recording by name, and by the host only when no teammate is named', () => {
    const sides = (speakers: [string, boolean][], team: string[], prospect: string | null) =>
      markSides(speakers.map(([speaker, isHost], at) => ({ speaker, isHost, text: 'Hi', at })), team, prospect).map((l) => l.rep)
    expect(sides([['Sam R.', false], ['Dana Owner', true], ['Lee', false]], ['Sam Rivera'], 'Dana Owner')).toEqual([true, false, false])
    // Same first name on both sides: the full names decide.
    expect(sides([['Dana Rivera', false], ['Dana Owner', true]], ['Dana Rivera'], 'Dana Owner')).toEqual([true, false])
    // A name inside another name is not that person.
    expect(sides([['Samantha', false], ['Sam', false]], ['Sam Rivera'], null)).toEqual([false, true])
    expect(sides([['Conference Room', true], ['Dana', false]], ['Sam Rivera'], 'Dana Owner')).toEqual([true, false])
    expect(sides([['Speaker 1', false], ['Speaker 2', false]], ['', 'Sam Rivera'], '')).toEqual([false, false])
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

  it('leaves out existing customers until one is said or the industry has a stay rate', () => {
    expect(repView(s, offers, estimates).base).toEqual([])
    expect(repView(s, offers, { ...estimates, stay: 0.8 }).base).toEqual([
      { key: 'existing', value: null, said: false },
      { key: 'stay', value: 0.8, said: false },
    ])
  })

  it('estimates past customers from the years in business, on their own numbers once both are said', () => {
    expect(repView(s, offers, estimates).pastCustomers).toBeNull()
    expect(repView(s, offers, null, 10).pastCustomers).toBeNull()
    // 720 enquiries said, 25% usual: 180 customers a year.
    expect(repView(s, offers, estimates, 10).pastCustomers).toEqual({ low: 900, high: 1800, years: 10, said: false })
    const both = applyExtraction(s, x({ numbers: [{ lever: 'conv', value: 0.5, quote: 'half of them' }] }), 2)
    expect(repView(both, offers, estimates, 10).pastCustomers).toEqual({ low: 1800, high: 3600, years: 10, said: true })
    expect(prospectView(both)).not.toHaveProperty('pastCustomers')
  })

  it('counts existing customers once heard, and calls the figures estimates until their stay rate is said', () => {
    const rebook: Offer = { id: 'r', name: 'Rebooking', lever: 'tx', stage: 'stay', price: 100, value: (v) => fixGain(v, { lever: 'tx', stage: 'stay' }) }
    const nums = (['conv', 'tx', 'sale', 'margin'] as const).map((lever, i) => ({ lever, value: [0.2, 1, 6000, 0.25][i]!, quote: 'q' }))
    const known = applyExtraction(s, x({ numbers: [...nums, { lever: 'existing', value: 100, quote: 'a hundred on plans' }] }), 2)
    const v = repView(known, [rebook], { ...estimates, stay: 0.8 })
    expect(v.estimated).toBe(true)
    expect(v.offers[0]).toMatchObject({ fit: 'possible', estimated: true })
    expect(v.offers[0]!.value).toBeCloseTo(100 * 0.02 / 2 * 6000 * 0.25)
    const all = applyExtraction(known, x({ numbers: [{ lever: 'stay', value: 0.9, quote: 'nine in ten' }] }), 2)
    expect(repView(all, [rebook], { ...estimates, stay: 0.8 }).estimated).toBe(false)
  })

  it('shows the prospect only what they said, and only while the math is on', () => {
    expect(prospectView(s)).toEqual({ prospect: 'Dana', showMath: false, said: {}, funnel: [], work: null, goal: null, gap: null, better: null })
    const on = prospectView({ ...s, showMath: true })
    expect(on.said).toEqual(s.said)
    expect(Object.keys(on).sort()).toEqual(['better', 'funnel', 'gap', 'goal', 'prospect', 'said', 'showMath', 'work'])
  })
})

describe('whoSpoke', () => {
  const mic = { speaker: 'Host', isHost: true, text: 'Hello', at: 1 }
  const computer = { speaker: 'Guest', isHost: false, text: 'Hi', at: 2 }

  it('takes the microphone for the rep and the rest for the prospect in an app Recall cannot notice', () => {
    expect([mic, computer].map((l) => whoSpoke(l, 'app', 'Sam Rivera', 'Dana Owner'))).toEqual([
      { ...mic, speaker: 'Sam Rivera' },
      { ...computer, speaker: 'Dana Owner' },
    ])
    expect(whoSpoke({ ...mic, isHost: false }, 'app', null, null)).toEqual({ ...mic, speaker: 'Rep' })
    expect(whoSpoke(computer, 'app', null, null).speaker).toBe('Prospect')
  })

  it('gives nobody the words of a room', () => {
    for (const line of [mic, computer]) expect(whoSpoke(line, 'room', 'Sam Rivera', 'Dana Owner')).toEqual({ ...line, speaker: 'In The Room', isHost: false })
  })
})
