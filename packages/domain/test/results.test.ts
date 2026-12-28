import { describe, expect, it } from 'vitest'
import { bestResult, changeText, parseResults, type ResultFields, resultSentence, typedNumber } from '../src/index.ts'

const conv = { key: 'conv', before: '30', beforeAt: '2026-11-02', after: '42%', afterAt: '2026-12-08' }
const sale = { key: 'sale', before: '$1,000', beforeAt: '2026-11-02', after: '1,100', afterAt: '2026-12-08' }
const fields = (to: Partial<ResultFields> = {}): ResultFields => ({ numbers: [conv, sale], business: 'A roofer in Ohio', did: 'Missed calls get a text', agreed: true, ...to })
const today = '2026-12-10'
const errorOf = (to: Partial<ResultFields>) => {
  const r = parseResults(fields(to), today)
  return r.ok ? null : r.error
}

describe('results of a won deal', () => {
  it('reads what was typed, and words the number that went up the most', () => {
    const r = parseResults(fields(), today)
    if (!r.ok) throw new Error(r.error)
    expect(r.results).toEqual({
      numbers: [
        { key: 'conv', before: 0.3, beforeAt: '2026-11-02', after: 0.42, afterAt: '2026-12-08' },
        { key: 'sale', before: 1000, beforeAt: '2026-11-02', after: 1100, afterAt: '2026-12-08' },
      ],
      business: 'A roofer in Ohio',
      did: 'Missed calls get a text',
      agreedOn: today,
    })
    expect(r.results.numbers.map(changeText)).toEqual(['up 40%', 'up 10%'])
    expect(resultSentence(bestResult(r.results.numbers)!)).toBe('Leads who become customers went from 30% to 42% in 36 days')
    expect(typedNumber('conv', 0.3)).toBe('30')
    expect(typedNumber('sale', null)).toBe('')
  })

  it('keeps the first day the client agreed, and none without their yes', () => {
    expect(parseResults(fields(), today, '2026-12-09')).toMatchObject({ results: { agreedOn: '2026-12-09' } })
    expect(parseResults(fields({ agreed: false }), today, '2026-12-09')).toMatchObject({ results: { agreedOn: null } })
  })

  it('works out no change, a fall, and nothing from zero', () => {
    expect(changeText({ before: 10, after: 10 })).toBe('no change')
    expect(changeText({ before: 10, after: 8 })).toBe('down 20%')
    expect(changeText({ before: 1000, after: 1001 })).toBe('up less than 1%')
    expect(changeText({ before: 0, after: 8 })).toBeNull()
    expect(changeText({ before: 10, after: null })).toBeNull()
    expect(bestResult([{ key: 'leads', before: 10, beforeAt: '2026-11-02', after: 8, afterAt: '2026-12-08' }])).toBeNull()
  })

  it.each([
    [{ numbers: [{ ...conv, before: '' }] }, 'enter the number from before the work'],
    [{ numbers: [{ ...conv, before: 'lots' }] }, 'from 0 to 100'],
    [{ numbers: [{ ...conv, after: '140' }] }, 'from 0 to 100'],
    [{ numbers: [{ ...sale, after: '-5' }] }, 'like 120'],
    [{ numbers: [{ ...conv, beforeAt: '' }] }, 'pick the day of the number before'],
    [{ numbers: [{ ...conv, afterAt: '2026-02-31' }] }, 'pick the day of the number after'],
    [{ numbers: [{ ...conv, afterAt: conv.beforeAt }] }, 'later day'],
    [{ numbers: [conv, conv] }, 'Pick each number once.'],
    [{ numbers: [{ ...conv, key: 'made-up' }] }, 'Pick each number once.'],
    [{ numbers: [{ ...conv, after: '20' }] }, 'Add a number that went up'],
    [{ business: ' ' }, 'Fill in the business.'],
    [{ did: '' }, 'Fill in what you automated.'],
  ])('says what is wrong: %#', (to, error) => {
    expect(errorOf(to)).toContain(error)
  })
})
