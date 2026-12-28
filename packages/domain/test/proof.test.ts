import { describe, expect, it } from 'vitest'
import { blockSources, CASE_STUDIES, exampleFor, forProspect, type PastWork, PLAYBOOK_TEMPLATES, withProof } from '../src/index.ts'

const own: PastWork = { playbook: 'dental', business: 'A dentist in Ohio', did: 'Missed calls get a text.', result: '12 more visits, worth $4,000', url: null }

describe('CASE_STUDIES', () => {
  it('names a publisher and an https link for every one, for industries that exist', () => {
    const ids = new Set(PLAYBOOK_TEMPLATES.map((p) => p.id))
    for (const [id, c] of Object.entries(CASE_STUDIES)) {
      expect(ids.has(id), id).toBe(true)
      expect(c.publisher, id).toBeTruthy()
      expect(new URL(c.url).protocol, id).toBe('https:')
    }
  })
})

describe('exampleFor', () => {
  it('gives a dental practice the dental case study with its publisher and link', () => {
    expect(exampleFor('Dental Practice', [])).toMatchObject({ business: 'Citrus Heights Dental', publisher: 'Solutionreach', url: expect.stringContaining('solutionreach.com'), own: false })
  })

  it("puts the agency's own newest work in that industry first, word for word", () => {
    const work = [{ ...own, playbook: 'hvac' }, own, { ...own, business: 'Older' }]
    expect(exampleFor('Family dentistry', work)).toEqual({ business: own.business, did: own.did, result: own.result, url: null, publisher: null, own: true })
    expect(exampleFor('Roofing', work)).toMatchObject({ business: 'Summit Roofing', own: false })
  })

  it('gives none to an industry with only weak examples, or one the library does not know', () => {
    for (const industry of ['Hair salon', 'Restaurant', 'Roadside Assistance', 'Mortgage broker', 'Submarine repair', null]) expect(exampleFor(industry, [own])).toBeNull()
  })
})

describe('withProof', () => {
  it('adds one part that always carries its credit, and takes it off again', () => {
    const blocks = withProof({}, exampleFor('Dental Practice', []))
    expect(forProspect(blocks).proof).toEqual({ ...CASE_STUDIES.dental, own: false })
    expect(blockSources(blocks)[0]).toMatchObject({ key: 'proof', sources: [expect.stringContaining('Published by Solutionreach')] })
    expect(forProspect(blocks, ['proof'])).toEqual({})
    expect(withProof(blocks, null)).toEqual({})
  })
})
