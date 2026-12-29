import { describe, expect, it } from 'vitest'
import { addPushbacks, applyExtraction, type CallState, type Extraction, type HeardPushback, type Line, newCall, openPushback, practicePrompt, practiceOwner, prospectView, PUSHBACK_KINDS, PUSHBACK_SECONDS, PUSHBACKS, repView, reviewedPushbacks, type Report } from '../src/index.ts'

const line = (rep: boolean, text: string, at: number): Line => ({ speaker: rep ? 'Sam' : 'Dana', text, at, rep })
const lines = [line(true, 'It is three thousand to set up.', 10), line(false, 'Okay. Let me think', 14), line(false, 'about it, Sam.', 17), line(true, 'That is too expensive for some.', 20)]
const heard = (...pushbacks: HeardPushback[]): Extraction => ({ numbers: [], checks: [], goal: null, gap: null, moneyQuestion: null, pushbacks, step: 4, askNext: { question: 'Thursday?', reason: '', alternates: [] } })
const call = (transcript = lines): CallState => ({ ...newCall({ repName: 'Sam', prospect: 'Dana' }), transcript, showMath: true })

describe('a pushback on a live call', () => {
  it('shows the rep their words and one question back', () => {
    const s = applyExtraction(call(), heard({ kind: 'think', quote: 'let me think about it' }), 4)
    expect(repView(s, [], null).pushback).toEqual({ kind: 'think', quote: 'let me think about it', at: 14, name: PUSHBACKS.think.name, ask: PUSHBACKS.think.ask, team: false })
  })

  it('is dropped when the owner did not say it, the rep did, or the kind is unknown', () => {
    const out = addPushbacks([], [{ kind: 'later', quote: 'not a good time' }, { kind: 'price', quote: 'too expensive' }, { kind: 'think', quote: '' }, { kind: 'other' as never, quote: 'let me think' }], lines)
    expect(out).toEqual([])
  })

  it('is kept once however often it is reported, and again when it is said again', () => {
    const p = { kind: 'think', quote: 'let me think about it' } as const
    const once = addPushbacks(addPushbacks([], [p, p], lines), [p], lines)
    expect(once).toHaveLength(1)
    expect(addPushbacks(once, [p], [...lines, line(false, 'Let me think about it.', 60)]).map((x) => x.at)).toEqual([14, 60])
  })

  it('leaves the screen once the call has moved on, and the newest one shows', () => {
    const two = [{ kind: 'think', quote: 'a', at: 10 }, { kind: 'price', quote: 'b', at: 20 }] as const
    expect(openPushback([...two], 20 + PUSHBACK_SECONDS)?.kind).toBe('price')
    expect(openPushback([...two], 21 + PUSHBACK_SECONDS)).toBeNull()
    // The org's own answer takes the place of the standard question, for that kind only.
    expect(openPushback([...two], 21, { price: 'Shall we start smaller?' })).toMatchObject({ ask: 'Shall we start smaller?', team: true })
    expect(openPushback([...two], 21, { think: 'About what?' })).toMatchObject({ ask: PUSHBACKS.price.ask, team: false })
  })

  it('keeps a cheaper tool apart from another company, in the words the model reads', () => {
    expect(PUSHBACKS.cheaper.means).toContain('a cheaper tool')
    expect(PUSHBACKS.comparing.means).toMatch(/other companies.*cheaper tool.*is cheaper, not this/)
    expect(PUSHBACKS.crm.means).toMatch(/already pay for.*is cheaper, not this/)
  })

  it('opens a call saved before pushbacks were heard', () => {
    const { pushbacks: _, ...old } = call()
    expect(repView(old, [], null).pushback).toBeNull()
    expect(applyExtraction(old, heard(), 4).pushbacks).toEqual([])
  })

  it('never reaches the prospect', () => {
    const seen = JSON.stringify(prospectView(applyExtraction(call(), heard({ kind: 'think', quote: 'let me think about it' }), 4)))
    for (const hidden of ['pushback', 'think', PUSHBACKS.think.ask]) expect(seen).not.toContain(hidden)
  })
})

describe('a vague answer to “let me think about it”', () => {
  const first: Line[] = [line(false, 'Let me think about it.', 10), line(true, 'What do you want to think over?', 15)]
  const think = { kind: 'think', quote: 'Let me think about it' } as const
  const open = (lines: Line[], heard: HeardPushback[], vague: string | null, answers = {}) => openPushback(addPushbacks(addPushbacks([], [think], first), heard, lines, vague), lines.at(-1)!.at, answers)

  it('shows the second question, whatever answer the team saved for the first', () => {
    const lines = [...first, line(false, 'I just need some time.', 20)]
    expect(open(lines, [], 'I just need some time', { think: 'About what?' })).toEqual({ kind: 'think', quote: 'I just need some time', at: 20, vague: true, name: PUSHBACKS.think.name, ask: PUSHBACKS.think.then, team: false })
    // Saying it again is as vague, and a later pass over the same lines changes nothing.
    const again = [...first, line(false, 'I want to think about it, really.', 20)]
    const once = addPushbacks(addPushbacks([], [think], first), [{ kind: 'think', quote: 'I want to think about it' }], again)
    expect(once.map((p) => !!p.vague)).toEqual([false, true])
    expect(addPushbacks(once, [], again)).toEqual(once)
  })

  it('does not show for a clear answer, before the rep asked, or once the call moved on', () => {
    const clear = [...first, line(false, 'It is the price.', 20)]
    expect(open(clear, [{ kind: 'price', quote: 'It is the price' }], 'It is the price')).toMatchObject({ kind: 'price', ask: PUSHBACKS.price.ask })
    expect(open([...first, line(false, 'It is the price, I have to think about it.', 20)], [{ kind: 'price', quote: 'It is the price' }, think], null)?.ask).not.toBe(PUSHBACKS.think.then)
    expect(open([first[0]!, line(false, 'I just need some time.', 12)], [], 'I just need some time')).toMatchObject({ at: 10, ask: PUSHBACKS.think.ask })
    expect(open([...first, line(false, 'I just need some time.', 11 + PUSHBACK_SECONDS)], [], 'I just need some time')).toBeNull()
  })

  it('needs the owner to have said it, and a pushback with a second question before it', () => {
    expect(open([...first, line(true, 'I just need some time.', 20)], [], 'I just need some time')?.ask).toBe(PUSHBACKS.think.ask)
    const price = addPushbacks([], [{ kind: 'price', quote: 'Too much' }], [line(false, 'Too much.', 10)])
    expect(addPushbacks(price, [], [line(false, 'Too much.', 10), line(true, 'What would it need to bring in?', 15), line(false, 'Hard to say.', 20)], 'Hard to say')).toEqual(price)
  })
})

describe('a pushback in a review', () => {
  it("quotes the owner and the rep's reply, in the order they were said", () => {
    const said = [line(true, 'Shall we start?', 1), line(false, 'Send me an email.', 2), line(true, 'What should it cover?', 3), line(false, 'And my partner decides.', 4)]
    expect(reviewedPushbacks(said, [{ kind: 'decider', owner: 3, rep: null }, { kind: 'email', owner: 1, rep: 2 }])).toEqual([
      { kind: 'email', line: 1, owner: 'Send me an email.', rep: 'What should it cover?' },
      { kind: 'decider', line: 3, owner: 'And my partner decides.', rep: null },
    ])
    // A rep's line, no line at all, the same line twice; a reply from before it, and one that is the owner's.
    expect(reviewedPushbacks(said, [{ kind: 'price', owner: 0, rep: 2 }, { kind: 'price', owner: 9, rep: 2 }, { kind: 'email', owner: 1, rep: 0 }, { kind: 'think', owner: 1, rep: 2 }])).toEqual([{ kind: 'email', line: 1, owner: 'Send me an email.', rep: null }])
    expect(reviewedPushbacks(said, [{ kind: 'email', owner: 1, rep: 3 }])[0]!.rep).toBeNull()
  })
})

describe('an owner in practice', () => {
  const report = { prospect: { name: 'Ada Lee' }, company: { name: 'Lee Roofing' }, industry: 'Roofing', problems: [], focus: null } as unknown as Report

  it.each(PUSHBACK_KINDS.map((k, i) => [k, i] as const))('has one pushback: %s', (kind, i) => {
    // Every pick lands on the same place in its list.
    const owner = { ...practiceOwner(report, null, () => (i + 0.5) / PUSHBACK_KINDS.length) }
    expect(owner.pushback).toBe(kind)
    const prompt = practicePrompt(owner)
    expect(prompt.split('Push back once on this call.')).toHaveLength(2)
    expect(prompt).toContain(PUSHBACKS[kind].says)
    expect(prompt).toContain(PUSHBACKS[kind].behind)
    for (const other of PUSHBACK_KINDS) if (other !== kind) expect(prompt).not.toContain(PUSHBACKS[other].says)
    // Only the rep's own screen coaches.
    expect(prompt).not.toContain(PUSHBACKS[kind].ask)
  })

  it('plays an owner saved before pushbacks as before', () => {
    const { pushback: _, ...old } = practiceOwner(report, null)
    expect(practicePrompt(old)).not.toMatch(/undefined|Push back once/)
  })
})
