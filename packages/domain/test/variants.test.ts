import { describe, expect, it } from 'vitest'
import {
  hasFive, LEVERS, liftGain, mixQuestion, newCall, type Offer, pickVariant, PLAYBOOK_TEMPLATES, publishedValues, repView, type UsualValues,
} from '../src/index.ts'

const variantsOf = (id: string) => PLAYBOOK_TEMPLATES.find((p) => p.id === id)!.variants!
const pick = (id: string, industry: string | null, site = '') => pickVariant(variantsOf(id), industry, site)?.name ?? null

describe('playbook variants', () => {
  it('splits every mixed industry', () => {
    const split = Object.fromEntries(PLAYBOOK_TEMPLATES.filter((p) => p.variants).map((p) => [p.id, p.variants!.map((v) => v.name)]))
    expect(split).toEqual({
      roofing: ['Insurance Claims', 'Retail Replacement', 'Commercial Roofing'],
      hvac: ['Repair And Service', 'New System Installs'],
      clinic: ['Insurance Clinic', 'Direct Primary Care', 'Specialty Clinic', 'Chiropractor', 'Veterinary Clinic'],
      gym: ['Coached Gym', 'Low-Price Gym'],
      restaurant: ['Restaurant Meals', 'Catering And Events', 'Hotel'],
      moving: ['Local Moves', 'Long-Distance Moves'],
      detailing: ['Mobile Detailing', 'Coating And Film'],
      trucking: ['Leased-On Owner-Operator', 'Own-Authority Operator', 'Small Fleet'],
      cleaning: ['Home Cleaning', 'Commercial Cleaning'],
      roadside: ['Private Cash Calls', 'Motor Club Work', 'Police Tows', 'Business Accounts'],
      salon: ['Hair Salon', 'Barbershop', 'Nail Salon', 'Day Spa', 'Chair Rental'],
      law: ['Estate Planning', 'Family Law', 'Criminal Defense'],
      online: ['Agency Or Consultant', 'Course Or Coaching', 'Online Store', 'Software Company'],
      contractor: ['Trade Contractor'],
    })
  })

  it('has a source for every number, or no number', () => {
    for (const p of PLAYBOOK_TEMPLATES) {
      for (const v of p.variants ?? []) {
        for (const l of LEVERS) {
          const at = `${p.id} ${v.id} ${l}`
          if (v.values[l] === null) expect(v.sources[l], at).toBeNull()
          else if (v.sources[l]) expect(v.sources[l], at).toMatch(/^https:\/\//)
          // Only how the sale is counted: a one-off job, a monthly bill or a weekly one.
          else expect(l === 'tx' && [1, 12, 52].includes(v.values.tx!), at).toBe(true)
        }
        expect(v.sources.stay !== undefined, `${p.id} ${v.id} stay`).toBe(v.values.stay !== undefined)
        for (const l of ['conv', 'margin'] as const) expect(v.values[l] ?? 0.5, `${p.id} ${v.id} ${l}`).toBeLessThanOrEqual(1)
      }
      const ids = (p.variants ?? []).map((v) => v.id)
      expect(new Set(ids).size, p.id).toBe(ids.length)
    }
  })

  it.each([
    ['cleaning', 'Commercial cleaning', 'Commercial Cleaning'],
    ['cleaning', 'Janitorial services', 'Commercial Cleaning'],
    ['cleaning', 'House cleaning and maid service', 'Home Cleaning'],
    ['detailing', 'Ceramic coating shop', 'Coating And Film'],
    ['hvac', 'Furnace repair', 'Repair And Service'],
    ['clinic', 'Direct primary care', 'Direct Primary Care'],
    ['law', 'Divorce lawyer', 'Family Law'],
    ['salon', 'Barbershop', 'Barbershop'],
    ['roadside', 'Towing and impound', 'Police Tows'],
    ['restaurant', 'Wedding caterer', 'Catering And Events'],
  ])('picks from the researched industry: %s, %s', (id, industry, name) => {
    expect(pick(id, industry)).toBe(name)
  })

  it.each([
    ['cleaning', 'Residential and commercial cleaning'],
    ['hvac', 'AC repair and installation'],
    ['roofing', 'Residential and commercial roofing'],
    ['roofing', 'Residential roofing'],
    ['salon', 'Hair salon and spa'],
    ['moving', 'Local and long distance moving'],
    ['restaurant', 'Restaurant and catering'],
    ['salon', 'Hair and nail salon'],
    ['salon', 'Salon and day spa'],
    ['law', 'Estate planning and family law'],
  ])('picks none when the industry names a mix: %s, %s', (id, industry) => {
    // Even when the site leans one way.
    expect(pick(id, industry, `${variantsOf(id)[0]!.match[0]} `.repeat(9))).toBeNull()
  })

  it('goes by the site when the industry is general, only on a clear lead', () => {
    const site = 'Ceramic coating packages. Paint correction before every ceramic coating. PPF and window tint. Interior detail add-on.'
    expect(pick('detailing', 'Car detailing', site)).toBe('Coating And Film')
    expect(pick('detailing', 'Car detailing', 'Ceramic coating. Full detail. Interior detail.')).toBeNull()
    expect(pick('detailing', 'Car detailing', 'Call us today.')).toBeNull()
    expect(pick('detailing', null, '')).toBeNull()
    // "of course" is not a course, and a longer phrase counts once.
    expect(pick('online', 'Online business', 'Of course we can help. Of course!')).toBeNull()
  })

  it('asks for the mix by name', () => {
    expect(mixQuestion(variantsOf('cleaning'))).toBe('How does your work split between home cleaning and commercial cleaning?')
    expect(mixQuestion(variantsOf('law'))).toBe('How does your work split between estate planning, family law and criminal defense?')
    expect(mixQuestion([])).toBeNull()
  })
})

describe('numbers nobody publishes', () => {
  const usual: UsualValues = { leads: null, conv: 0.45, tx: 1, sale: 16500, margin: null }
  const offer: Offer = { id: 'o', name: 'Speed', lever: 'conv', price: 2000, value: (v) => liftGain(v, 'conv') }
  const say = (values: Record<string, number>) => ({ ...newCall(), said: Object.fromEntries(Object.entries(values).map(([k, value]) => [k, { value, quote: 'q', at: 1 }])) })

  it('leaves them out of the published ones', () => {
    expect(publishedValues(usual)).toEqual({ conv: 0.45, tx: 1, sale: 16500 })
    expect(hasFive(publishedValues(usual))).toBe(false)
    // Margin alone missing is enough to stop the formula.
    expect(hasFive(publishedValues({ ...usual, leads: 100 }))).toBe(false)
    expect(hasFive(publishedValues({ ...usual, leads: 100, margin: 0.3 }))).toBe(true)
  })

  it('shows the known ones on the call, and no money figure until the rest are said', () => {
    const before = repView(say({ leads: 200 }), [offer], usual)
    expect(before.offers).toEqual([])
    expect(before.board.map((b) => [b.value, b.gain])).toEqual([[200, null], [0.45, null], [1, null], [16500, null], [null, null]])

    const after = repView(say({ leads: 200, margin: 0.3 }), [offer], usual)
    expect(after.offers[0]!.value).toBeCloseTo(200 * 0.045 * 16500 * 0.3)
    expect(after.estimated).toBe(true)
  })
})
