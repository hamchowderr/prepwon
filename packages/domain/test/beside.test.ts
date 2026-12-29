import { describe, expect, it } from 'vitest'
import { applyExtraction, askingNow, besideView, type CallState, type Extraction, newCall, NOTHING_YET, openingLines, questionsByHand, repView, TRIED_BEFORE, WHO_ELSE } from '../src/index.ts'

const heard = (x: Partial<Extraction> = {}): Extraction => ({ numbers: [], checks: [], goal: null, gap: null, moneyQuestion: null, pushbacks: [], step: 1, askNext: { question: 'What happens to a missed call?', reason: 'It finds the leak.', alternates: ['Who picks up?'] }, ...x })
const call = (...said: string[]): CallState => ({ ...newCall({ prospect: 'Dana Ortiz', opening: openingLines() }), transcript: said.map((text, i) => ({ speaker: 'Dana', text, at: i * 10, rep: false })) })
const after = (s: CallState, x: Partial<Extraction>) => applyExtraction(s, heard(x), s.transcript.length)
const view = (s: CallState, team = {}) => repView(s, [], { leads: 600, conv: 0.2, tx: 1.2, sale: 9000, margin: 0.3 }, null, null, team)

describe('what to ask now', () => {
  it('opens the call, then follows the next question', () => {
    const s = call('Hello')
    expect(askingNow(view(s))).toMatchObject({ label: 'Open The Call', lines: openingLines().map((l) => ({ name: l.name, text: l.line })), then: null })
    expect(askingNow(view(after(s, {})))).toEqual({ label: 'Ask Next', said: null, lines: [{ name: null, text: 'What happens to a missed call?' }], why: 'It finds the leak.', or: ['Who picks up?'], then: null })
  })

  it('goes over the last call in place of the opening', () => {
    const s = { ...call(), recap: [{ name: 'The Problem', line: 'Last time I heard this.' }] }
    expect(askingNow(view(s))).toMatchObject({ label: 'Go Over The Last Call', lines: [{ name: 'The Problem', text: 'Last time I heard this.' }] })
  })

  it('answers what they just pushed back with first, then goes on', () => {
    const s = after(call('It is too expensive'), { pushbacks: [{ kind: 'price', quote: 'It is too expensive' }] })
    expect(askingNow(view(s))).toMatchObject({ said: 'It is too expensive', why: null, then: 'What happens to a missed call?' })
    expect(askingNow(view(s, { price: 'Compared to what?' }))).toMatchObject({ lines: [{ name: null, text: 'Compared to what?' }], why: "Your team's answer" })
  })

  it('puts a fixed question before the next one, with its reason', () => {
    const now = askingNow(view(after(call('We miss calls all the time'), { problem: 'We miss calls all the time' })))
    expect(now.label).toBe('Ask Next · Ask For A Real Example')
    expect(now.why).toBeTruthy()
    expect(now.then).toBe('What happens to a missed call?')
  })

  it('has nothing to ask before anything is known', () => {
    expect(askingNow(view(newCall()))).toEqual({ label: 'Ask Next', said: null, lines: [], why: null, or: [], then: null })
  })
})

describe('the window beside the meeting', () => {
  it('shows the gap and the five numbers as text, and says where each came from', () => {
    const s = after(call('We get 50 a month', 'They go to voicemail'), { numbers: [{ lever: 'leads', value: 50, per: 'month', quote: 'We get 50 a month' }], gap: { lever: 'conv', evidence: 'They go to voicemail' } })
    const b = besideView(view(s), [])
    expect(b).toMatchObject({ owner: 'Dana', waiting: NOTHING_YET, gap: { name: 'Conversion', evidence: 'They go to voicemail', gain: null } })
    expect(b.numbers).toHaveLength(5)
    expect(b.numbers[0]).toEqual({ name: 'Leads', value: '600', from: 'Said', weakest: false })
    expect(b.numbers[1]).toEqual({ name: 'Conversion', value: '20%', from: 'Est', weakest: true })
  })

  it('says what fixing the gap brings in, once a service has a price', () => {
    const s = after(call('They go to voicemail'), { gap: { lever: 'conv', evidence: 'They go to voicemail' } })
    const v = repView(s, [{ id: 's', name: 'Text Back', lever: 'conv', price: 1500, value: () => 48_000 }], { leads: 600, conv: 0.2, tx: 1.2, sale: 9000, margin: 0.3 })
    expect(besideView(v, []).gap?.gain).toBe('$48,000/yr')
  })

  it('has no number for what nobody said or published', () => {
    const b = besideView(repView(newCall(), [], null), [])
    expect(b.owner).toBe('The prospect')
    expect(b.gap).toBeNull()
    expect(b.numbers.every((n) => n.value === '?' && n.from === 'Ask')).toBe(true)
  })
})

describe('questions a rep asks alone', () => {
  const problem = { lever: 'conv' as const, problem: 'Calls go to voicemail.', quote: '', source: '', ask: 'What happens to a call on a roof?', basis: 'business' as const }

  it('goes from the opening through the report to who decides, each once', () => {
    const q = questionsByHand(call(), {
      askFirst: 'Homes or shops?',
      questions: [{ from: 'mix', ask: 'What takes most of your week?', why: 'It shows the limit.' }, { from: 'usual', ask: 'What happens to a call on a roof?', why: 'Often missed.' }],
      problems: [problem],
      numbersToAsk: [{ lever: 'leads', name: 'Leads', question: 'How many enquiries?' }],
      tried: { ask: 'What did you try?', why: 'So you do not repeat it.' },
      whoElse: { ask: 'Who else decides?', why: 'They can stop it.' },
    })
    expect(q.map((x) => x.ask)).toEqual([...openingLines().map((l) => l.line), 'Homes or shops?', 'What takes most of your week?', 'What happens to a call on a roof?', 'What did you try?', 'How many enquiries?', 'Who else decides?'])
    expect(q[4]).toEqual({ name: 'Open Up The Problem', ask: 'What takes most of your week?', why: 'It shows the limit.' })
  })

  it('leaves out what an earlier call answered', () => {
    const asks = questionsByHand(call(), { problems: [problem], tried: null, whoElse: null }).map((q) => q.ask)
    expect(asks).not.toContain(TRIED_BEFORE.ask)
    expect(asks).not.toContain(WHO_ELSE.ask)
    expect(asks).toContain(problem.ask)
  })

  it('has the questions every call needs when there is no report', () => {
    const q = questionsByHand({ ...call(), recap: [{ name: 'Last Time', line: 'You said this.' }] }, null)
    expect(q[0]).toEqual({ name: 'Last Time', ask: 'You said this.', why: null })
    expect(q.map((x) => x.name)).toEqual(['Last Time', TRIED_BEFORE.name, ...Array(5).fill('Get Their Numbers'), WHO_ELSE.name])
  })
})
