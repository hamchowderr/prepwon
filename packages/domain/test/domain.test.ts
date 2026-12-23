import { readFileSync, readdirSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  calc, fmt, matchPlaybook, PLAYBOOK_TEMPLATES, SERVICE_TEMPLATES, leverBoard, LEVERS, LEVER_INFO, NUMBER_QUESTIONS, liftGain, money, percent, rankOffers, stayFromMonthlyLoss, weakestLever,
  type Offer, type Values,
} from '../src/index.ts'

const v: Values = { leads: 100, conv: 0.5, tx: 2, sale: 200, margin: 0.25 }

const offers: Offer[] = [
  { id: 'a', name: 'Offer A', lever: 'conv', price: 100, value: (x) => liftGain(x, 'conv') },
  { id: 'b', name: 'Offer B', lever: 'sale', price: 50, value: (x) => liftGain(x, 'sale') * 2 },
  { id: 'c', name: 'Offer C', lever: 'leads', price: 10, needs: (s) => (s.hours ? undefined : 'How many hours?'), value: (_x, s) => (s.hours ?? 1) * 1000 },
]

describe('calc and liftGain', () => {
  it('computes customers, revenue and profit', () => {
    expect(calc(v)).toEqual({ customers: 50, revenue: 20000, profit: 5000 })
  })
  it.each(LEVERS)('a 10%% lift on %s adds 10%% of profit', (lever) => {
    expect(liftGain(v, lever)).toBeCloseTo(500, 6)
  })
  it('takes a custom lift', () => {
    expect(liftGain(v, 'leads', 0.5)).toBeCloseTo(2500, 6)
  })
  it('has info for every lever', () => {
    expect(Object.keys(LEVER_INFO)).toEqual([...LEVERS])
  })
})

describe('weakestLever', () => {
  it('breaks the exact tie toward conversion', () => {
    expect(weakestLever(v)).toBe('conv')
  })
  it('picks the lever with the biggest lift when lifts differ', () => {
    expect(weakestLever(v, { sale: 0.3 })).toBe('sale')
    expect(weakestLever(v, { conv: 0.05, tx: 0.2, margin: 0.1 })).toBe('tx')
  })
  it('falls back to first lever order on a tie without conversion', () => {
    expect(weakestLever(v, { conv: 0, leads: 0.1 })).toBe('leads')
  })
})

describe('formatting', () => {
  it('formats money with defaults and overrides', () => {
    expect(money(1234.6)).toBe('$1,235')
    expect(money(-1234)).toBe('-$1,234')
    expect(money(0.2)).toBe('$0')
    expect(money(1234, { currency: 'EUR', locale: 'de-DE' }).replace(/\s/g, ' ')).toBe('1.234 €')
  })
  it('formats percents and levers', () => {
    expect(percent(0.255)).toBe('25.5%')
    expect(fmt('conv', 0.2)).toBe('20%')
    expect(fmt('stay', 0.805)).toBe('80.5%')
    expect(fmt('existing', 1290)).toBe('1,290')
    expect(fmt('sale', 2500)).toBe('$2,500')
    expect(fmt('tx', 1.056)).toBe('1.06')
    expect(fmt('leads', 1200)).toBe('1,200')
    expect(fmt('leads', 1200, { locale: 'de-DE' })).toBe('1.200')
  })
})

describe('rankOffers', () => {
  const base = { offers, estimates: v }
  it('puts the confirmed leak first, then by value', () => {
    const r = rankOffers({ ...base, said: v, leak: 'conv', signals: { hours: 2 } })
    expect(r.map((x) => x.offer.id)).toEqual(['a', 'c', 'b'])
    expect(r[0]).toMatchObject({ fit: 'strong', estimated: false, paybackDays: 73 })
    expect(r[0]!.value).toBeCloseTo(500, 6)
    expect(r[1]!.fit).toBe('possible')
  })
  it('asks before valuing offers that need an unheard number', () => {
    const r = rankOffers({ ...base, said: v })
    const c = r.find((x) => x.offer.id === 'c')!
    expect(c).toMatchObject({ fit: 'ask', ask: 'How many hours?', estimated: true })
    expect(r.at(-1)!.offer.id).toBe('c')
  })
  it('marks estimates and waits for unsaid levers', () => {
    const r = rankOffers({ ...base, said: { leads: 100 }, leak: 'conv' })
    expect(r.find((x) => x.offer.id === 'a')).toMatchObject({ fit: 'strong', estimated: true })
    expect(r.find((x) => x.offer.id === 'b')!.fit).toBe('ask')
  })
  it('reports null payback for zero value', () => {
    const zero: Offer = { id: 'z', name: 'Z', lever: 'tx', price: 5, value: () => 0 }
    expect(rankOffers({ offers: [zero], said: v, estimates: v })[0]!.paybackDays).toBeNull()
  })
  it('counts payback after the monthly price, and none when nothing is paid once', () => {
    const rank = (price: number | null, monthly: number | null) =>
      rankOffers({ offers: [{ id: 'm', name: 'M', lever: 'tx', price, monthly, value: () => 3650 }], said: v, estimates: v })[0]!.paybackDays
    expect(rank(100, null)).toBe(10)
    expect(rank(100, 100)).toBe(15)
    expect(rank(100, 400)).toBeNull()
    expect(rank(null, 100)).toBeNull()
  })
  it('builds a lever board', () => {
    const board = leverBoard({ ...base, said: { leads: 100 }, leak: 'conv' })
    expect(board.find((b) => b.lever === 'leads')).toMatchObject({ said: true, value: 100 })
    expect(board.find((b) => b.lever === 'conv')).toMatchObject({ said: false, weakest: true })
    expect(board.find((b) => b.lever === 'margin')!.gain).toBeNull()
  })
})

describe('package hygiene', () => {
  const src = readdirSync(new URL('../src', import.meta.url)).map((f) => readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8'))
  it('has no Node imports', () => {
    for (const code of src) expect(code).not.toMatch(/from ['"](node:|fs|path|os|crypto)/)
  })
  it('holds no default estimates or price text', () => {
    for (const code of src) expect(code).not.toMatch(/DEFAULT_ESTIMATES|priceText|ADMIN_RATE/)
  })
})

describe('library', () => {
  it('has a usual stay rate only where one is published, and never a count of customers', () => {
    expect(PLAYBOOK_TEMPLATES.filter((p) => p.values.stay !== undefined).map((p) => p.id)).toEqual(['pest', 'gym'])
    for (const p of PLAYBOOK_TEMPLATES) {
      expect(p.values.existing, p.name).toBeUndefined()
      expect(p.sources.stay !== undefined, p.name).toBe(p.values.stay !== undefined)
    }
    // 5.5% leaving a month.
    expect(PLAYBOOK_TEMPLATES.find((p) => p.id === 'gym')!.values.stay).toBeCloseTo(stayFromMonthlyLoss(0.055), 3)
  })

  it('marks the services that keep customers', () => {
    expect(SERVICE_TEMPLATES.filter((s) => s.stage === 'stay').map((s) => s.id)).toEqual(['reactivation', 'rebooking'])
  })

  it('has whole template ids, sane numbers, and no prices', () => {
    const ids = PLAYBOOK_TEMPLATES.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const p of PLAYBOOK_TEMPLATES) {
      expect(p.values.conv).toBeGreaterThan(0);
      expect(p.values.conv).toBeLessThanOrEqual(1);
      expect(p.values.margin ?? 0.5).toBeLessThanOrEqual(1);
      for (const src of Object.values(p.sources)) if (src) expect(src).toMatch(/^https:\/\//);
    }
    for (const s of SERVICE_TEMPLATES) expect(s).not.toHaveProperty('price');
  });

  const template = (id: string) => PLAYBOOK_TEMPLATES.find((p) => p.id === id)!

  it('counts one case per injury client', () => {
    expect(calc({ ...template('injury').values, margin: 0.4 }).revenue).toBeCloseTo(698_400, 6)
  })

  it.each([
    ['injury', { tx: 1 }],
    ['dental', { conv: 0.55 }],
    ['pt', { margin: 0.2 }],
    ['contractor', { leads: 145, sale: 103_000, margin: 0.3 }],
  ])('holds the corrected numbers for %s', (id, values) => {
    expect(template(id).values).toMatchObject(values)
  })

  it('holds a margin only where a page gives one before overhead, with net profit in its own field', () => {
    const all = PLAYBOOK_TEMPLATES.flatMap((p) => [p, ...(p.variants ?? []).map((v) => ({ ...v, id: `${p.id} ${v.id}` }))])
    for (const p of all) {
      expect(p.values.margin === null, p.id).toBe(p.sources.margin === null)
      if (p.net) {
        expect(p.net.source, p.id).toMatch(/^https:\/\//)
        expect(p.net.value, p.id).toBeLessThan(p.values.margin ?? 1)
      }
    }
    expect(PLAYBOOK_TEMPLATES.filter((p) => p.values.margin !== null).map((p) => [p.id, p.values.margin])).toEqual([
      ['roofing', 0.3], ['hvac', 0.5], ['plumbing', 0.45], ['pest', 0.58], ['medspa', 0.5], ['dental', 0.74], ['pt', 0.2], ['mortgage', 0.5], ['contractor', 0.3],
    ])
    expect(all.filter((p) => p.net).map((p) => [p.id, p.net!.value])).toEqual([
      ['hvac', 0.06], ['restaurant meals', 0.028], ['property', 0.11], ['cleaning commercial', 0.019], ['salon', 0.07], ['contractor', 0.063], ['online agency', 0.13], ['online store', 0.106],
    ])
  })

  it('names the margin for what it is, and never as profit', () => {
    expect(LEVER_INFO.margin).toEqual({ name: 'Kept From Each Sale Before Overhead', unit: 'after the labor and materials for the job' })
    for (const text of [LEVER_INFO.margin.name, LEVER_INFO.margin.unit, NUMBER_QUESTIONS.margin]) expect(text).not.toMatch(/profit|after costs/i)
    expect(NUMBER_QUESTIONS.margin).toMatch(/labor and materials/)
  })

  it('cites a page for every corrected number that comes from one', () => {
    expect(template('dental').sources.conv).toContain('liine.com')
    expect(template('pt').sources.margin).toContain('sec.gov')
    expect(template('contractor').sources).toMatchObject({ leads: expect.any(String), sale: expect.any(String), margin: expect.stringContaining('eyeonhousing.org') })
    expect(template('cleaning').sources.sale).toContain('franchisechatter.com')
  })

  it.each([
    ['property', 'sale'], ['online', 'margin'], ['salon', 'sale'], ['salon', 'margin'], ['roofing', 'sale'], ['trucking', 'margin'],
    ['roadside', 'sale'], ['roadside', 'margin'], ['hvac', 'conv'], ['plumbing', 'conv'], ['realestate', 'margin'],
  ] as const)('shows the %s %s as an estimate, because no page supports it', (id, lever) => {
    expect(template(id).sources[lever]).toBeNull()
  })

  it('names one to three directory sites for every industry, as bare domains', () => {
    for (const p of PLAYBOOK_TEMPLATES) {
      expect(p.directories.length, p.name).toBeGreaterThan(0)
      expect(p.directories.length, p.name).toBeLessThanOrEqual(3)
      for (const d of p.directories) expect(d, p.name).toMatch(/^[a-z0-9-]+(\.[a-z0-9-]+)+$/)
    }
  })

  it('names every industry in Title Case', () => {
    for (const p of PLAYBOOK_TEMPLATES) {
      for (const word of p.name.split(' ')) expect(word, p.name).toMatch(/^(HVAC|[A-Z][a-z]+)$/);
    }
  });

  it('lists the industries builders sell to', () => {
    const names = PLAYBOOK_TEMPLATES.map((p) => p.name);
    expect(names).toHaveLength(23);
    for (const n of ['Property Management', 'Moving Company', 'Car Detailing', 'Trucking', 'Cleaning Service', 'Roadside Assistance', 'Salon', 'General Contractor', 'Law Firm', 'Online Service Business']) {
      expect(names).toContain(n);
    }
  });

  it.each([
    ['residential property management', 'Property Management'],
    ['local movers', 'Moving Company'],
    ['mobile auto detailing', 'Car Detailing'],
    ['flatbed trucking', 'Trucking'],
    ['house cleaning and maid service', 'Cleaning Service'],
    ['24/7 towing', 'Roadside Assistance'],
    ['hair salon', 'Salon'],
    ['kitchen remodeling', 'General Contractor'],
    ['estate planning law firm', 'Law Firm'],
    ['digital marketing agency', 'Online Service Business'],
    ['personal injury law firm', 'Personal Injury Law'],
    ['duct cleaning', 'HVAC'],
    ['drain cleaning', 'Plumbing'],
    ['roofing contractor', 'Roofing'],
    ['truck accident lawyer', 'Personal Injury Law'],
    ['motor carrier', 'Trucking'],
    ['freight carrier', 'Trucking'],
    ['intermodal', 'Trucking'],
    ['drayage', 'Trucking'],
    ['Carrier air conditioner dealer', 'HVAC'],
    ['authorized Carrier dealer', 'HVAC'],
    ['day spa', 'Salon'],
    ['massage', 'Salon'],
    ['ecommerce store', 'Online Service Business'],
    ['e-commerce store', 'Online Service Business'],
    ['Shopify store', 'Online Service Business'],
    ['roof claims with your insurance carrier', 'Roofing'],
    ['med spa with facials and massage', 'Med Spa'],
    ['restaurant with an online store for gift cards', 'Restaurant'],
  ])('matches %s to %s', (industry, name) => {
    expect(matchPlaybook(industry, PLAYBOOK_TEMPLATES)?.name).toBe(name);
  });

  it.each(['electrician', 'landscaping'])('has no playbook for %s', (industry) => {
    expect(matchPlaybook(industry, PLAYBOOK_TEMPLATES)).toBeNull();
  });

  it('matches an industry by name or match words at a word start, longest first', () => {
    const books = [
      { name: 'Roofing', match: ['roof'] },
      { name: 'Plumbing', match: ['plumb'] },
      { name: 'Commercial Roofing', match: ['commercial roof'] },
    ];
    expect(matchPlaybook('residential roofing', books)?.name).toBe('Roofing');
    expect(matchPlaybook('Commercial roofing contractor', books)?.name).toBe('Commercial Roofing');
    expect(matchPlaybook('waterproofing', books)).toBeNull();
    expect(matchPlaybook(null, books)).toBeNull();
  });
});
