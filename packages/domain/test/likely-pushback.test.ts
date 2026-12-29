import { describe, expect, it } from 'vitest'
import { applyExtraction, type CallState, type Extraction, INDUSTRY_TALK, LIKELY_COUNT, likelyIn, likelyPushbacks, type Line, newCall, prospectView, PUSHBACK_KINDS, PUSHBACKS, PUTS_OFF_KINDS, type ReportFact, repView, settledPushbacks, AFTER_YES, WHO_ELSE } from '../src/index.ts'

const fact = (field: string, value: ReportFact['value']): ReportFact => ({ field, label: field, value, source: null, quote: null })

describe('the pushback a report expects', () => {
  it('is always three kinds, each with its reason', () => {
    for (const talk of [undefined, ...Object.values(INDUSTRY_TALK)]) {
      const picked = likelyPushbacks([], talk?.putsOff)
      expect(picked).toHaveLength(LIKELY_COUNT)
      expect(new Set(picked.map((p) => p.kind)).size).toBe(LIKELY_COUNT)
      expect(picked.every((p) => p.why)).toBe(true)
    }
  })

  it('starts from the research, leaves room for the industry, and says what each rests on', () => {
    const facts = [fact('company_description', 'A family-owned roofing company'), fact('tools_used', ['Jobber', 'Mailchimp', 'Wix']), fact('hiring', ['Roofer'])]
    expect(likelyPushbacks(facts, INDUSTRY_TALK.hvac!.putsOff)).toEqual([
      { kind: 'decider', why: 'The research found “family-owned”, so more than one person may have a say.' },
      { kind: 'crm', why: 'They already use Jobber and Mailchimp, and may say a tool they have does it.' },
      { kind: 'price', why: 'What puts owners in this industry off: Reports that look good while the phone stays quiet.' },
    ])
    expect(likelyPushbacks([fact('hiring', ['None found'])]).map((p) => p.kind)).toEqual(['think', 'price', 'decider'])
  })

  it('knows only things an industry lists, and has something to ask early for every kind', () => {
    const listed = new Set(Object.values(INDUSTRY_TALK).flatMap((t) => t.putsOff))
    expect(Object.keys(PUTS_OFF_KINDS).filter((x) => !listed.has(x))).toEqual([])
    for (const k of PUSHBACK_KINDS) expect(PUSHBACKS[k].early).toMatch(/\?$/)
  })

  it('leaves older reports without any', () => {
    expect(likelyIn({})).toEqual([])
    expect(likelyIn({ pushbacks: likelyPushbacks([]) })[0]).toMatchObject({ name: 'Wants To Think About It', early: PUSHBACKS.think.early })
  })
})

describe('settling one early on a live call', () => {
  const lines: Line[] = [
    { speaker: 'Sam', text: 'Did anyone try to fix it?', at: 5, rep: true },
    { speaker: 'Dana', text: 'My nephew set up an app and nobody opened it.', at: 9, rep: false },
  ]
  const likely = [{ kind: 'cheaper' as const, why: 'They already use Jobber.' }, { kind: 'trust' as const, why: 'Common here.' }]
  const heard = (over: Partial<Extraction> = {}): Extraction => ({ numbers: [], checks: [], goal: null, gap: null, moneyQuestion: null, pushbacks: [], step: 2, askNext: { question: 'How many a week?', reason: '', alternates: [] }, ...over })
  const gap = { lever: 'conv' as const, evidence: 'Calls ring out.' }
  const call = (over: Partial<CallState> = {}): CallState => ({ ...newCall({ repName: 'Sam', prospect: 'Dana', likely }), transcript: lines, showMath: true, tried: { quote: 'My nephew set up an app', at: 9 }, ...over })
  const ask = (s: CallState) => repView(s, [], null).askNow

  it('is suggested once the gap is found, one at a time', () => {
    expect(ask(applyExtraction(call(), heard(), 2))).toBeNull()
    expect(ask(applyExtraction(call(), heard({ gap }), 2))).toEqual({ name: 'Before They Say It: Has A Cheaper Way', ask: PUSHBACKS.cheaper.early, why: 'They already use Jobber.' })
  })

  it('drops one once it is dealt with, in any of the ways that can happen', () => {
    const next = PUSHBACKS.trust.early
    expect(ask(applyExtraction(call(), heard({ gap, settled: [{ kind: 'cheaper', quote: 'nobody opened it' }] }), 2))?.ask).toBe(next)
    expect(ask(call({ step: 2, gap, pushbacks: [{ kind: 'cheaper', quote: 'nobody opened it', at: 9 }] }))?.ask).toBe(next)
    expect(ask(call({ step: 2, gap, transcript: [...lines, { speaker: 'Sam', text: PUSHBACKS.cheaper.early, at: 12, rep: true }] }))?.ask).toBe(next)
    expect(settledPushbacks(call({ decider: { role: null, quote: 'just me', at: 0 } }))).toEqual(new Set(['decider']))
    // Words the owner never said settle nothing.
    expect(ask(applyExtraction(call(), heard({ gap, settled: [{ kind: 'cheaper', quote: 'we never tried' }] }), 2))?.ask).toBe(PUSHBACKS.cheaper.early)
  })

  it('stops once a price is on the table or the next step is being agreed', () => {
    expect(ask(call({ step: 2, gap, moneyQuestion: { text: 'What does it cost?', at: 9 } }))).toBeNull()
    const decided = { decider: { role: null, quote: 'just me', at: 0 } }
    expect(ask(call({ step: 3, gap }))).toEqual(WHO_ELSE)
    expect(ask(call({ step: 3, gap, ...decided }))?.ask).toBe(PUSHBACKS.cheaper.early)
    expect(ask(call({ step: 4, gap, ...decided }))).toEqual(AFTER_YES)
  })

  it('opens a call saved before it was kept, and never reaches the prospect', () => {
    const { likely: _l, settled: _s, ...old } = call({ step: 2, gap })
    expect(ask(applyExtraction(old, heard(), 2))).toBeNull()
    expect(JSON.stringify([prospectView(call({ step: 2, gap })), repView(call(), [], null)])).not.toMatch(/Jobber|Common here/)
  })
})
