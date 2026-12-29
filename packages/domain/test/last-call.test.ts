import { describe, expect, it } from 'vitest'
import { NUMBER_NAMES, pageLine, type Report, reportQuestions, sameWebsite, settledProblems, withoutAnswered, worksheet } from '../src/index.ts'

const problem = (ask: string, usual?: string) => ({ lever: 'conv' as const, problem: 'p', quote: 'q', source: 'https://a.test', ask, basis: 'business' as const, ...(usual && { usual }) })
const report = {
  version: 1,
  askFirst: 'Repairs or new roofs?',
  questions: [
    { from: 'mix', ask: 'Repairs or new roofs?', why: '' },
    { from: 'limit', ask: 'Crews or calls?', why: '' },
    { from: 'research', ask: 'Who answers during jobs?', why: '' },
  ],
  problems: [problem('Who answers during jobs?', 'missed-calls'), problem('Do old quotes get a call?')],
  openQuestions: [{ field: 'prices', label: 'Prices', question: 'Do you show prices?', checked: null }],
  numbersToAsk: [
    { lever: 'leads', name: 'Leads', question: 'How many enquiries?' },
    { lever: 'conv', name: 'Conversion', question: 'How many become customers?' },
  ],
} as unknown as Report

describe('the next report after an earlier call', () => {
  it('lists each question once', () => {
    expect(reportQuestions(report)).toEqual(['Repairs or new roofs?', 'Crews or calls?', 'Who answers during jobs?', 'Do old quotes get a call?', 'Do you show prices?'])
    expect(reportQuestions({ version: 1, notes: ['Failed'] } as unknown as Report)).toEqual([])
  })

  it('asks nothing already answered, in the report or as a number', () => {
    const left = withoutAnswered(report, {
      numbers: [{ key: 'leads', value: 720, quote: '60 a month', on: '2026-12-10T15:00:00Z' }],
      answered: [{ question: 'Repairs or new roofs?', answer: 'New roofs' }, { question: 'Do you show prices?', answer: 'No' }, { question: 'How many become customers?', answer: 'About one in five' }],
      settled: [],
    })
    expect(left.askFirst).toBeNull()
    expect(left.questions!.map((q) => q.ask)).toEqual(['Crews or calls?', 'Who answers during jobs?'])
    expect(left.openQuestions).toEqual([])
    expect(left.numbersToAsk).toEqual([])
    expect(left.problems).toHaveLength(2)
  })

  it('asks who else decides until an earlier call answered it', () => {
    const asks = { ...report, whoElse: { ask: 'Who else has a say?', why: '' } }
    expect(reportQuestions(asks)).toContain('Who else has a say?')
    const left = (question: string) => withoutAnswered(asks, { numbers: [], answered: [{ question, answer: 'My brother' }], settled: [] }).whoElse
    expect(left('Who else has a say?')).toBeNull()
    expect(left('Crews or calls?')).toEqual(asks.whoElse)
  })

  it('asks again for no number or funnel stage they gave on an earlier call', () => {
    const said = (value: number) => ({ value, quote: 'q', at: 0 })
    const { rows } = withoutAnswered({ ...report, worksheet: worksheet({ playbookId: 'roofing', kind: null }) }, { numbers: [{ key: 'sale', value: 9000, quote: 'nine', on: '2026-12-10T15:00:00Z' }], funnel: { reached: said(0.3), closed: said(0.2) }, answered: [], settled: [] }).worksheet!
    expect(rows.map((r) => r.key)).toEqual(['leads', 'booked', 'showed', 'tx', 'stay', 'existing', 'margin'])
  })

  it('knows a usual problem it asked about in other words', () => {
    const settled = settledProblems(report, [{ question: 'Who answers during jobs?', answer: 'Nobody' }])
    expect(settled).toEqual(['missed-calls'])
    const reworded = { ...report, questions: [{ from: 'research' as const, ask: 'What happens to missed calls?', why: '' }], problems: [problem('What happens to missed calls?', 'missed-calls')] }
    expect(withoutAnswered(reworded, { numbers: [], answered: [], settled })).toMatchObject({ questions: [], problems: [] })
  })

  it('leaves a report with nothing answered as it was', () => {
    expect(withoutAnswered(report, { numbers: [], answered: [], settled: [] })).toEqual(report)
  })

  it('names each number in title case', () => {
    expect(NUMBER_NAMES).toMatchObject({ leads: 'Leads', sale: 'Average Sale', stay: 'Stay Each Year' })
  })

  it('tells what became of the page', () => {
    expect(pageLine({ opens: 0, lastOpenedAt: null, acceptedBy: null })).toBe('Your page has not been opened.')
    expect(pageLine({ opens: 1, lastOpenedAt: 'x', acceptedBy: null })).toBe('Your page was opened once.')
    expect(pageLine({ opens: 3, lastOpenedAt: 'x', acceptedBy: null })).toBe('Your page was opened 3 times.')
    expect(pageLine({ opens: 3, lastOpenedAt: 'x', acceptedBy: 'Dana' })).toBe('Dana accepted your page.')
  })
})

describe('sameWebsite', () => {
  it('matches one business and never two', () => {
    expect(sameWebsite('https://www.ridge.test/', 'ridge.test/contact')).toBe(true)
    expect(sameWebsite('https://ridge.test', 'https://other.test')).toBe(false)
    expect(sameWebsite('https://facebook.com/ridge', 'https://facebook.com/other')).toBe(false)
    expect(sameWebsite('', '')).toBe(false)
    expect(sameWebsite(null, 'https://ridge.test')).toBe(false)
  })
})
