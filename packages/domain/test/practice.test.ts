import { describe, expect, it } from 'vitest'

import { INDUSTRY_TALK, industryOwner, industryQuestions, MADE_UP, PLAYBOOK_TEMPLATES, PRACTICE_INDUSTRIES, PRACTICE_MANNERS, practiceOpening, practiceOwner, practiceProgress, practicePrompt, callReview, practiceReview, type PracticeReview, type Report } from '../src/index.ts'

const report = (over: Partial<Report> = {}): Report => ({
  version: 1,
  prospect: { name: 'Ada Lee', email: 'ada@example.com', website: 'https://example.com' },
  company: { name: 'Example Roofing', domain: 'example.com', description: null },
  industry: 'Roofing',
  facts: [],
  notFound: [],
  problems: [{ lever: 'conv', problem: 'Quotes are never followed up', quote: '', source: '', ask: 'What happens after a quote?', basis: 'industry' }],
  focus: null,
  fixes: [],
  numbersToAsk: [],
  notes: [],
  ...over,
})
const usual = { leads: 1200, conv: 0.2, tx: 1, sale: 15000, margin: 0.3 }

describe('the owner of a practice call', () => {
  it("has the report's problem, and numbers near the industry's with the problem's lever lower", () => {
    const owner = practiceOwner(report(), usual, () => 0.5)
    expect(owner).toEqual({
      name: 'Ada Lee',
      business: 'Example Roofing',
      industry: 'Roofing',
      manner: 'busy',
      problem: { lever: 'conv', text: 'Quotes are never followed up', ask: 'What happens after a quote?' },
      numbers: { leads: 1200, conv: 0.14, tx: 1, sale: 15000, margin: 0.3 },
      pushback: 'later',
    })
  })

  it('has a usual problem on the focus lever when the report found none', () => {
    const focus = { lever: 'tx', name: 'Transactions', gain: 1, playbook: 'Roofing', source: '' } as const
    const owner = practiceOwner(report({ problems: [], focus }), usual, () => 0)
    expect(owner.problem).toEqual({ lever: 'tx', text: 'Customers buy once and never hear from you again.', ask: 'What happens with a customer after the first job is done?' })
  })

  it('does not know its numbers without a playbook', () => {
    const owner = practiceOwner(report({ industry: null }), null)
    expect(owner.numbers).toBeNull()
    expect(practicePrompt(owner)).toContain('You do not know your numbers by heart')
  })

  it('keeps every template to numbers an owner could say', () => {
    for (const t of PLAYBOOK_TEMPLATES)
      for (const r of [0, 0.3, 0.5, 0.999]) {
        const v = practiceOwner(report(), t.values, () => r).numbers!
        for (const n of Object.values(v)) if (n !== null) expect(n, `${t.id} at ${r}`).toBeGreaterThan(0)
        expect(v.conv, t.id).toBeLessThanOrEqual(0.95)
        expect(v.margin === null, t.id).toBe(t.values.margin === null)
        expect(v.margin ?? 0.5, t.id).toBeLessThanOrEqual(0.95)
        expect(v.leads % 12, t.id).toBe(0)
      }
  })

  it('is told its problem and numbers, to hold them back, and never to coach', () => {
    const prompt = practicePrompt(practiceOwner(report(), usual, () => 0.5))
    expect(prompt).toContain('Quotes are never followed up')
    expect(prompt).toContain('about 100 a month')
    expect(prompt).toContain('about 14 out of every 100')
    expect(prompt).toContain('about $15,000')
    expect(prompt).toContain('about 30 cents of every dollar')
    expect(prompt).toContain('Give a number only when the rep asks')
    expect(prompt).toContain('Never coach')
  })

  it('has never worked out a margin nobody publishes, and still knows the rest', () => {
    const owner = practiceOwner(report(), { ...usual, margin: null }, () => 0.5)
    expect(owner.numbers).toEqual({ leads: 1200, conv: 0.14, tx: 1, sale: 15000, margin: null })
    const prompt = practicePrompt(owner)
    expect(prompt).toContain('after the labor and materials for the job: you have never worked it out')
    expect(prompt).toContain('about $15,000')
    expect(prompt).not.toContain('cents of every dollar')
  })

  it('holds back the number the rep misses most, unless it does not know it', () => {
    const owner = practiceOwner(report(), usual, () => 0.5)
    expect(practicePrompt(owner)).not.toContain('Hold back most')
    expect(practicePrompt({ ...owner, guarded: 'margin' })).toContain('Hold back most on what is left of a sale')
    expect(practicePrompt({ ...owner, guarded: 'margin' })).toContain('as soon as they ask for it directly')
    expect(practicePrompt({ ...owner, guarded: 'margin', numbers: { ...owner.numbers!, margin: null } })).not.toContain('Hold back most')
    expect(practicePrompt({ ...owner, guarded: 'leads', numbers: null })).not.toContain('Hold back most')
  })

  it.each(PRACTICE_MANNERS)('knows it booked the meeting when it is $mood, whoever it is', ({ id, joins }) => {
    const booked = { ...practiceOwner(report(), usual), manner: id }
    for (const owner of [booked, ...PRACTICE_INDUSTRIES.map((i) => industryOwner(i.id, id))]) {
      expect(practiceOpening(owner)).toContain(`Hi, this is ${owner.name}. ${joins}`)
      const prompt = practicePrompt(owner)
      expect(prompt).toContain('This is a meeting you booked')
      expect(prompt).toContain('Never ask who is calling, why they are calling or what this is about')
      expect(prompt).toContain(owner.scene ? 'because of what you asked for as the call opened' : 'If the rep asks why you booked')
      // Nothing left that describes a call out of the blue.
      expect(`${practiceOpening(owner)} ${prompt}`).not.toMatch(/speaking\.|Hello\?|A sales rep booked/)
    }
  })

  it("does not guess a booked prospect's voice from the name", () => {
    expect(practiceOwner(report(), usual)).not.toHaveProperty('voice')
  })

  it('is told to write words for speaking', () => {
    expect(practicePrompt(practiceOwner(report(), usual))).toContain('Everything you write is spoken aloud')
  })

  it('drops braces and line breaks that came from a website', () => {
    const owner = practiceOwner(report({ prospect: { name: '{{x}}\nAda', email: '', website: '' } }), usual)
    expect(practiceOpening(owner)).toMatch(/^Hi, this is x Ada\. /)
    expect(practiceOpening(practiceOwner(report({ prospect: { name: '', email: '', website: '' } }), usual))).toMatch(/^Hi there\. /)
  })
})

describe('the review of a practice call', () => {
  const owner = practiceOwner(report(), usual, () => 0.5)
  const line = (rep: boolean, text: string) => ({ speaker: rep ? 'You' : 'Ada Lee', text, at: 0, rep })
  const lines = [
    line(false, 'Hello, Ada Lee speaking.'),
    line(true, 'How many enquiries a month?'),
    line(false, 'About a hundred.'),
    line(true, 'And after a quote goes out?'),
    line(false, 'Nothing, honestly.'),
    line(false, 'Can you send me something?'),
    line(true, 'I will send a plan on Friday.'),
  ]
  const none = { numbers: [], problem: null, nextStep: null, pushbacks: [] }

  it('quotes what was found, and gives a question for each miss', () => {
    const r = practiceReview(owner, lines, { numbers: [{ lever: 'leads', rep: 1, owner: 2 }], problem: { rep: 3, owner: 4 }, nextStep: { rep: 6, owner: 5 }, pushbacks: [{ kind: 'email', owner: 5, rep: 6 }] })
    expect(r.numbers.map((n) => [n.lever, n.found?.owner ?? n.question])).toEqual([
      ['leads', 'About a hundred.'],
      ['conv', 'Out of ten enquiries, how many become customers?'],
      ['tx', 'How many times does a customer buy from you in a year?'],
      ['sale', 'What does a typical sale come to?'],
      ['margin', 'Out of every $100 from a sale, how much is left after the labor and materials for that job?'],
    ])
    expect(r.problem).toEqual({
      lever: 'conv',
      text: 'Quotes are never followed up',
      question: 'What happens after a quote?',
      found: { rep: 'And after a quote goes out?', owner: 'Nothing, honestly.' },
    })
    expect(r.nextStep).toEqual({ rep: 'I will send a plan on Friday.', owner: 'Can you send me something?' })
    expect(r.pushbacks).toEqual([{ kind: 'email', line: 5, owner: 'Can you send me something?', rep: 'I will send a plan on Friday.' }])
    expect(r.repPercent).toBe(56) // 18 of 32 words
  })

  it('counts a finding as a miss unless both lines exist, one from each side, the answer last', () => {
    for (const [rep, ownerLine] of [[1, 40], [-1, 2], [0, 2], [1, 3], [3, 2], [1.5, 2]] as const) {
      const at = { rep, owner: ownerLine }
      const r = practiceReview(owner, lines, { ...none, numbers: [{ lever: 'leads', ...at }], problem: at })
      expect([r.numbers[0]!.found, r.problem.found], `${rep} and ${ownerLine}`).toEqual([null, null])
    }
    expect(practiceReview(owner, [], none)).toMatchObject({ repPercent: 0, nextStep: null })
  })

  it('checks a real call against each problem its report listed', () => {
    const problems = [{ lever: 'conv', problem: 'Calls go to voicemail.', ask: 'What happens to a missed call?' }, { lever: 'sale', problem: 'Quotes are thin.', ask: '' }] as never
    const r = callReview(problems, lines, { numbers: [{ lever: 'leads', rep: 1, owner: 2 }], problems: [{ problem: 0, rep: 3, owner: 4 }, { problem: 1, rep: 4, owner: 3 }, { problem: 9, rep: 3, owner: 4 }], nextStep: null, pushbacks: [] })
    expect(r.numbers[0]!.found).toEqual({ rep: lines[1]!.text, owner: lines[2]!.text })
    expect(r.problems).toMatchObject([
      { text: 'Calls go to voicemail.', question: 'What happens to a missed call?', found: { rep: lines[3]!.text, owner: lines[4]!.text } },
      { text: 'Quotes are thin.', found: null },
    ])
    expect(r.problems[1]!.question).toBeTruthy()
    expect(r.example).toBeNull()
    expect(callReview([], lines, { numbers: [], problems: [], example: { rep: 3, owner: 4 }, nextStep: null, pushbacks: [] }).example).toEqual({ rep: lines[3]!.text, owner: lines[4]!.text })
    expect(callReview([], [], { numbers: [], problems: [], nextStep: null, pushbacks: [] })).toMatchObject({ repPercent: 0, problems: [] })
  })
})

describe('an owner made up from an industry', () => {
  it('covers the 17 industries', () => expect(PRACTICE_INDUSTRIES).toHaveLength(17))

  describe.each(PRACTICE_INDUSTRIES)('$name', ({ id, name, trade }) => {
    const talk = INDUSTRY_TALK[id]!

    it('has a usual problem of the industry, a made-up name and business, and its numbers', () => {
      for (const r of [0, 0.3, 0.5, 0.999]) {
        const owner = industryOwner(id, 'busy', { random: () => r })
        expect(owner).toMatchObject({ industry: name, manner: 'busy' })
        const [first, ...last] = owner.name.split(' ')
        expect(MADE_UP.first[owner.voice!]).toContain(first)
        expect(MADE_UP.last).toContain(last.join(' '))
        expect(MADE_UP.business).toContain(owner.business.slice(0, -trade.length - 1))
        const usual = talk.problems.find((p) => p.problem === owner.problem.text)!
        expect(!usual.kinds || usual.scene?.numbers).toBeTruthy()
        expect(owner.problem).toEqual({ lever: usual.stage === 'stay' ? 'tx' : usual.stage, text: usual.problem, ask: usual.ask })
        expect(owner.numbers!.sale).toBeGreaterThan(0)
      }
    })

    it('never has the same problem twice in a row', () => {
      let last: string | null = null
      for (let i = 0; i < 40; i++) {
        const text: string = industryOwner(id, 'vague', { last }).problem.text
        expect(text).not.toBe(last)
        last = text
      }
    })

    it("is told the trade's words and what puts it off", () => {
      const prompt = practicePrompt(industryOwner(id, 'burned'))
      for (const w of talk.words) expect(prompt).toContain(`${w.word} (${w.means})`)
      for (const off of talk.putsOff) expect(prompt).toContain(off)
      expect(prompt).not.toContain('undefined')
    })

    it('gives the rep questions about the industry', () => {
      const asks = industryQuestions(id)
      expect(asks[0]).toBe(talk.limit.ask)
      expect(asks.length).toBeGreaterThanOrEqual(4)
    })
  })

  it("uses the company's own numbers when given", () => {
    const usual = { leads: 1200, conv: 0.2, tx: 1, sale: 15000, margin: 0.3 }
    const { numbers, problem } = industryOwner('roofing', 'busy', { usual, random: () => 0.5 })
    expect({ ...numbers, [problem.lever]: usual[problem.lever] }).toEqual(usual)
  })
})

describe('an owner whose problem has a scene', () => {
  const withScene = [['restaurant', 'rush-phone'], ['salon', 'no-shows'], ['online', 'left-carts']] as const
  /** The owner with this problem, found by trying every pick. */
  const ownerWith = (id: (typeof withScene)[number][0], problemId: string) => {
    const p = INDUSTRY_TALK[id]!.problems.find((x) => x.id === problemId)!
    for (let r = 0; r < 1; r += 0.01) {
      const owner = industryOwner(id, 'busy', { random: () => r })
      if (owner.problem.text === p.problem) return { owner, p, scene: p.scene! }
    }
    throw new Error(`${problemId} is never picked`)
  }

  it('is in restaurants, salons and online businesses, once each', () => {
    const all = Object.entries(INDUSTRY_TALK).flatMap(([id, t]) => t.problems.filter((p) => p.scene).map((p) => [id, p.id]))
    expect(all.sort()).toEqual([...withScene].map((x) => [...x]).sort())
  })

  it.each(withScene)('opens a %s call with the request, and tells %s only when asked', (id, problemId) => {
    const { owner, scene } = ownerWith(id, problemId)
    expect(practiceOpening(owner)).toBe(`Hi, this is ${owner.name}. I'm here for our meeting. I have something right after this, so let's get into it. ${scene.wants}`)
    const prompt = practicePrompt(owner)
    expect(prompt).toContain(`only when the rep asks about it: ${scene.day}`)
    expect(prompt).toContain(`only if the rep asks what you have tried or what worries you: ${scene.tried}`)
    expect(prompt).toContain(scene.putsOff)
    expect(prompt).not.toContain('undefined')
    // Figures belong to the numbers, or the owner would say two that disagree.
    expect(Object.values({ ...scene, numbers: '' }).join(' ')).not.toMatch(/\d/)
  })

  it.each(withScene)('reviews a %s call against %s and the question that finds it', (id, problemId) => {
    const { owner, p } = ownerWith(id, problemId)
    const r = practiceReview(owner, [], { numbers: [], problem: null, nextStep: null, pushbacks: [] })
    expect(r.problem).toEqual({ lever: p.stage, text: p.problem, question: p.ask, found: null })
  })

  it("has numbers of its own kind of business, not the whole industry's", () => {
    const { owner } = ownerWith('online', 'left-carts')
    const usual = PLAYBOOK_TEMPLATES.find((t) => t.id === 'online')!.values
    expect(owner.numbers!.sale).toBeLessThan(usual.sale / 10)
    expect(practicePrompt(owner)).toMatch(/People who put something in the cart: about [\d,]+ a month\.\nOf those, how many pay: about \d+ out of every 100\./)
    expect(ownerWith('salon', 'no-shows').owner.counts).toBeUndefined()
  })

  it('changes nothing for a problem without one', () => {
    const owner = industryOwner('roofing', 'busy', { random: () => 0 })
    expect(owner).not.toHaveProperty('scene')
    expect(practiceOpening(owner).endsWith("let's get into it.")).toBe(true)
    expect(practicePrompt(owner)).toContain('\nEnquiries: about')
    expect(practicePrompt(owner)).not.toContain('You opened the call')
  })
})

describe('progress over practice calls', () => {
  const quote = { rep: 'Q', owner: 'A' }
  const call = (found: string[], rest = false): PracticeReview => ({
    repPercent: 50,
    numbers: (['leads', 'conv', 'tx', 'sale', 'margin'] as const).map((lever) => ({ lever, question: '', found: found.includes(lever) ? quote : null })),
    problem: { lever: 'conv', text: '', question: '', found: rest ? quote : null },
    nextStep: rest ? quote : null,
  })
  const every = ['leads', 'conv', 'tx', 'sale', 'margin']

  it('counts the latest ten calls and names the number missed most', () => {
    const p = practiceProgress([...Array.from({ length: 9 }, () => call(['leads', 'conv', 'tx', 'margin'], true)), call(every), call(every)])
    expect(p).toEqual({
      calls: 10,
      numbers: [{ lever: 'leads', found: 10 }, { lever: 'conv', found: 10 }, { lever: 'tx', found: 10 }, { lever: 'sale', found: 1 }, { lever: 'margin', found: 10 }],
      problem: 9,
      nextStep: 9,
      weakest: 'sale',
    })
  })

  it('names none under three calls, or when none was missed', () => {
    expect(practiceProgress([])).toMatchObject({ calls: 0, weakest: null })
    expect(practiceProgress([call([]), call([])]).weakest).toBeNull()
    expect(practiceProgress([call([]), call([]), call([])]).weakest).toBe('leads')
    expect(practiceProgress([call(every), call(every), call(every)]).weakest).toBeNull()
  })
})
