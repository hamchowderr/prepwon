import { describe, expect, it } from 'vitest'
import { INDUSTRY_TALK, LEVERS, matchIndustry, pickQuestions, PLAYBOOK_TEMPLATES, type Problem, unitOf } from '../src/index.ts'

const talks = Object.entries(INDUSTRY_TALK)
const found = (over: Partial<Problem> = {}): Problem => ({
  lever: 'leads', problem: 'New enquiries may wait.', quote: 'call back in 3 days', source: 'https://b.co/', ask: 'Who sees a new enquiry first?', basis: 'business', ...over,
})

describe('industry talk', () => {
  it('covers every library industry except Mortgage Broker and Real Estate Agent', () => {
    const missing = PLAYBOOK_TEMPLATES.filter((p) => !INDUSTRY_TALK[p.id]).map((p) => p.id)
    expect(missing).toEqual(['mortgage', 'realestate'])
    expect(talks.filter(([id]) => !PLAYBOOK_TEMPLATES.some((p) => p.id === id))).toEqual([])
  })

  it.each(talks)('%s has five problems, questions and words, each written to be checked', (id, talk) => {
    expect(talk.problems.length).toBeGreaterThanOrEqual(5)
    expect(new Set([talk.limit.ask, ...talk.problems.map((p) => p.ask)]).size).toBe(talk.problems.length + 1)
    expect(new Set(talk.problems.map((p) => p.id)).size).toBe(talk.problems.length)
    expect(talk.words.length).toBeGreaterThanOrEqual(5)
    expect(talk.putsOff.length).toBeGreaterThanOrEqual(2)
    expect(talk.unit.one).toMatch(/^[a-z]+$/)
    expect(talk.unit.many).not.toBe(talk.unit.one)
    expect(talk.limit.ask).toMatch(/[?.]$/)
    const kinds = PLAYBOOK_TEMPLATES.find((p) => p.id === id)!.variants?.map((v) => v.id) ?? []
    for (const p of talk.problems) {
      expect([...LEVERS, 'stay']).toContain(p.stage)
      // What can happen in the industry, never what this business does or what it costs them.
      expect(p.problem).toMatch(/\b(can|may)\b/)
      expect(p.problem).not.toMatch(/[%$]|\b(los(e|es|ing|t|s)|leak|wast|money|revenue|profit|half|percent)/i)
      for (const k of [...(p.kinds ?? []), ...(p.except ?? []), ...Object.keys(talk.limits ?? {}), ...Object.keys(talk.units ?? {})]) expect(kinds, p.id).toContain(k)
    }
  })

  it.each(talks)('%s fills five questions for each kind of business, and when the kind is unclear', (id, talk) => {
    const variants = PLAYBOOK_TEMPLATES.find((p) => p.id === id)!.variants ?? []
    for (const kind of variants.map((v) => v.id)) expect(pickQuestions({ talk, kind, mix: null }, []), `${id} ${kind}`).toHaveLength(5)
    expect(pickQuestions({ talk, kind: null, mix: variants.length ? 'How does it split?' : null }, [])).toHaveLength(5)
  })
})

describe('matchIndustry', () => {
  it('asks for the mix when the kind is unclear, and names the kind when it is not', () => {
    expect(matchIndustry('cleaning service')).toMatchObject({ kind: null, mix: 'How does your work split between home cleaning and commercial cleaning?' })
    expect(matchIndustry('commercial cleaning')).toMatchObject({ kind: 'commercial', mix: null })
    expect(matchIndustry('cleaning service', 'Office cleaning.')).toMatchObject({ kind: 'commercial', mix: null })
    expect(matchIndustry('dental practice')).toMatchObject({ kind: null, mix: null })
  })

  it("counts room for more work in this kind of business's own unit", () => {
    for (const [industry, many] of [['hotel', 'room nights'], ['restaurant', 'tables'], ['electrician', 'jobs'], ['general contractor', 'projects']] as const)
      expect(unitOf(matchIndustry(industry)!).many, industry).toBe(many)
  })

  it('is null for an industry the library has no talk for', () => {
    for (const industry of [null, 'bank', 'mortgage broker']) expect(matchIndustry(industry)).toBeNull()
  })
})

/** What people call the businesses in each industry, with the kind it should find after a bar. */
const COMMON: Record<string, string[]> = {
  dental: ['dentist', 'orthodontist', 'pediatric dentist', 'oral surgeon', 'endodontist'],
  hvac: ['HVAC company', 'heating and air conditioning contractor', 'furnace repair|service', 'HVAC and electrical'],
  plumbing: ['plumber', 'plumbing and electrical services', 'drain cleaning'],
  pest: ['pest control', 'exterminator'],
  contractor: ['general contractor', 'kitchen remodeling', 'home renovation company', 'home remodeling and painting', 'electrician|trade', 'electrical contractor|trade', 'landscaping|trade', 'landscaper|trade', 'flooring|trade', 'painting contractor|trade', 'house painter|trade', 'handyman|trade', 'fence company|trade', 'concrete contractor|trade', 'carpenter|trade'],
  law: ['family law firm|family', 'divorce lawyer|family', 'estate planning attorney|estate', 'immigration lawyer'],
  injury: ['personal injury law firm', 'car accident lawyer'],
  medspa: ['med spa', 'medical spa', 'botox clinic'],
  roofing: ['roofing company', 'commercial roofing|commercial'],
  property: ['property management company', 'HOA management'],
  moving: ['moving company', 'local movers|local'],
  gym: ['gym', 'yoga studio|coached', 'pilates studio|coached', 'martial arts school|coached', 'crossfit gym|coached', 'personal trainer|coached', 'fitness center'],
  detailing: ['auto detailing', 'ceramic coating shop|coating'],
  trucking: ['trucking company', 'freight carrier'],
  cleaning: ['cleaning service', 'maid service|home', 'janitorial company|commercial'],
  roadside: ['towing company', 'roadside assistance'],
  salon: ['hair salon|hair', 'barber shop|barber', 'nail salon|nails', 'massage therapist|spa', 'day spa|spa'],
  restaurant: ['restaurant|meals', 'cafe|meals', 'coffee shop|meals', 'bakery|meals', 'pizzeria|meals', 'caterer|events', 'hotel|hotel', 'bed and breakfast|hotel'],
  pt: ['physical therapist'],
  clinic: ['primary care clinic', 'chiropractor|chiro', 'chiropractic clinic|chiro', 'veterinary clinic|vet', 'veterinarian|vet', 'animal hospital|vet', 'functional medicine|specialty'],
  online: ['marketing agency|agency', 'web design agency|agency', 'online course creator|course', 'ecommerce store|store', 'SaaS|software', 'software company|software'],
}

describe('common business names', () => {
  const names = Object.entries(COMMON).flatMap(([id, all]) => all.map((n) => [n.split('|')[0]!, id, n.split('|')[1] ?? null] as const))

  it.each(names)('%s is in %s, kind %s', (name, id, kind) => {
    const m = matchIndustry(name)!
    expect(m.talk).toBe(INDUSTRY_TALK[id])
    expect(m.kind).toBe(kind)
    expect(pickQuestions(m, [])).toHaveLength(5)
  })

  it('asks a business of its own in its own words, and never offers it as part of a mix', () => {
    const asks = (industry: string) => pickQuestions(matchIndustry(industry)!, []).map((q) => q.ask).join(' ')
    expect(asks('hotel')).toContain('rooms')
    expect(asks('hotel')).not.toMatch(/kitchen|menu|food/)
    expect(asks('veterinary clinic')).not.toContain('patient fill in')
    expect(asks('electrician')).toContain('three good jobs')
    expect(matchIndustry('medical clinic')!.mix).not.toMatch(/vet|chiro/i)
    expect(matchIndustry('general contractor')!.mix).toBeNull()
  })

  it('does not take a business for another kind its website mentions', () => {
    expect(matchIndustry('dining', 'Hotel guests welcome.')).toBeNull()
    expect(matchIndustry('medical clinic', 'chiropractor chiropractor chiropractor')).toMatchObject({ kind: null })
    expect(matchIndustry('general contractor', 'Flooring, painting, landscaping, fencing.')).toMatchObject({ kind: null })
  })
})

describe('pickQuestions', () => {
  it('asks a cleaning or dental business about staff or capacity before anything on more enquiries', () => {
    for (const industry of ['commercial cleaning', 'house cleaning', 'cleaning service', 'dental practice']) {
      const m = matchIndustry(industry)!
      const questions = pickQuestions(m, [found()])
      const limit = questions.findIndex((q) => q.from === 'limit')
      expect(limit, industry).toBe(m.mix ? 1 : 0)
      expect(questions.findIndex((q) => q.ask === found().ask), industry).toBeGreaterThan(limit)
    }
  })

  it("puts this business's own evidence before its industry's, and both before the usual questions", () => {
    const m = matchIndustry('dental practice')!
    const questions = pickQuestions(m, [found({ basis: 'industry', ask: 'Industry?' }), found({ ask: 'Business?' })])
    expect(questions.map((q) => q.from)).toEqual(['limit', 'research', 'research', 'usual', 'usual'])
    expect(questions.slice(1, 3).map((q) => q.ask)).toEqual(['Business?', 'Industry?'])
  })

  it('does not ask the usual question about a problem the research already points to', () => {
    const m = matchIndustry('dental practice')!
    const first = m.talk.problems[0]!
    const asks = pickQuestions(m, [found({ usual: first.id })]).map((q) => q.ask)
    expect(asks).toContain(found().ask)
    expect(asks).not.toContain(first.ask)
  })

  it('marks a problem without evidence as usual, never as found', () => {
    for (const [, talk] of talks) expect(pickQuestions({ talk, kind: null, mix: null }, []).some((q) => q.from === 'research')).toBe(false)
  })

  it('leaves out what only another kind of business has', () => {
    const about = (industry: string) => pickQuestions(matchIndustry(industry)!, []).map((q) => q.ask).join(' ')
    expect(matchIndustry('ecommerce store')).toMatchObject({ kind: 'store' })
    expect(about('ecommerce store')).toContain('second time')
    expect(about('ecommerce store')).not.toContain('biggest client')
    expect(about('digital marketing agency')).toContain('biggest client')
  })
})
