import { describe, expect, it } from 'vitest'
import { countCalls, parseOutcome, tallyDeals, winRate, winRatesByPlaybook } from '../src/index.ts'

const blank = { stage: '', reason: '', nextStep: '', nextAt: '', value: '', monthly: '' }

describe('parseOutcome', () => {
  it('needs a stage', () => {
    expect(parseOutcome(blank)).toEqual({ ok: false, errors: { stage: 'Pick how the call went.' } })
    expect(parseOutcome({ ...blank, stage: 'maybe' })).toMatchObject({ ok: false, errors: { stage: expect.any(String) } })
  })

  it('needs a reason for a won or lost deal', () => {
    expect(parseOutcome({ ...blank, stage: 'won' })).toEqual({ ok: false, errors: { reason: 'Say what closed it.' } })
    expect(parseOutcome({ ...blank, stage: 'lost', reason: '  ' })).toEqual({ ok: false, errors: { reason: 'Say why they said no.' } })
  })

  it('needs a next step for an open deal and drops any reason', () => {
    expect(parseOutcome({ ...blank, stage: 'open' })).toEqual({ ok: false, errors: { nextStep: 'Say what happens next.' } })
    expect(parseOutcome({ ...blank, stage: 'open', reason: 'ignored', nextStep: ' Send the follow-up page ', nextAt: '2026-12-20' })).toEqual({
      ok: true,
      outcome: { stage: 'open', reason: null, nextStep: 'Send the follow-up page', nextAt: '2026-12-20', value: null, monthly: null },
    })
  })

  it('reads an amount with a dollar sign and commas', () => {
    const r = parseOutcome({ ...blank, stage: 'won', reason: 'Saw the missed calls', value: '$4,500.50' })
    expect(r).toEqual({ ok: true, outcome: { stage: 'won', reason: 'Saw the missed calls', nextStep: null, nextAt: null, value: 4500.5, monthly: null } })
  })

  it('keeps a monthly value beside the one-time value', () => {
    const r = parseOutcome({ ...blank, stage: 'won', reason: 'ok', value: '1,500', monthly: '$497' })
    expect(r).toMatchObject({ ok: true, outcome: { value: 1500, monthly: 497 } })
    expect(parseOutcome({ ...blank, stage: 'won', reason: 'ok', monthly: '497' })).toMatchObject({ outcome: { value: null, monthly: 497 } })
  })

  it('asks nothing more of a no-show or a poor fit, and keeps no amount for them', () => {
    expect(parseOutcome({ ...blank, stage: 'no_show', reason: 'ignored', value: '4500' })).toEqual({
      ok: true,
      outcome: { stage: 'no_show', reason: null, nextStep: null, nextAt: null, value: null, monthly: null },
    })
    expect(parseOutcome({ ...blank, stage: 'not_fit', nextStep: 'Ask again in spring', monthly: '497' })).toEqual({
      ok: true,
      outcome: { stage: 'not_fit', reason: null, nextStep: 'Ask again in spring', nextAt: null, value: null, monthly: null },
    })
    expect(parseOutcome({ ...blank, stage: 'not_fit', reason: ' Too small ' })).toMatchObject({ outcome: { reason: 'Too small' } })
  })

  it('refuses a bad amount, a bad date and long text', () => {
    const r = parseOutcome({ stage: 'lost', reason: 'x'.repeat(501), nextStep: '', nextAt: '2026-02-30', value: '-3', monthly: 'some' })
    expect(r).toEqual({
      ok: false,
      errors: { reason: 'Keep it under 500 characters.', nextAt: 'Pick a date.', value: 'Enter an amount, like 4500.', monthly: 'Enter an amount, like 497.' },
    })
    expect(parseOutcome({ ...blank, stage: 'won', reason: 'ok', value: 'lots' })).toMatchObject({ ok: false, errors: { value: expect.any(String) } })
  })
})

describe('win rates', () => {
  it('is null before any deal is decided', () => {
    expect(winRate(0, 0)).toBeNull()
    expect(winRate(1, 3)).toBe(0.25)
  })

  it('tallies stages and the value of won deals', () => {
    expect(
      tallyDeals([
        { stage: 'won', value: 4000, monthly: null },
        { stage: 'won', value: null, monthly: 497 },
        { stage: 'lost', value: 9000, monthly: null },
        { stage: 'open', value: 1000, monthly: null },
      ]),
    ).toEqual({ open: 1, won: 2, lost: 1, rate: 2 / 3, wonValue: 4000, wonMonthly: 497 })
  })

  it('leaves no-shows and poor fits out of the win rate and the playbooks', () => {
    const deals = (['won', 'no_show', 'not_fit'] as const).map((stage) => ({ stage, value: 100, monthly: null, playbook: stage }))
    expect(tallyDeals(deals)).toEqual({ open: 0, won: 1, lost: 0, rate: 1, wonValue: 100, wonMonthly: 0 })
    expect(winRatesByPlaybook(deals).map((r) => r.playbook)).toEqual(['won'])
  })

  it('groups by playbook, most decided deals first', () => {
    const rows = winRatesByPlaybook([
      { stage: 'won', value: 1, monthly: null, playbook: 'Dental' },
      { stage: 'lost', value: 1, monthly: null, playbook: 'Roofing' },
      { stage: 'won', value: 1, monthly: null, playbook: 'Roofing' },
      { stage: 'open', value: 1, monthly: null, playbook: null },
    ])
    expect(rows.map((r) => [r.playbook, r.won, r.lost, r.open, r.rate])).toEqual([
      ['Roofing', 1, 1, 0, 0.5],
      ['Dental', 1, 0, 0, 1],
      ['No Playbook', 0, 0, 1, null],
    ])
  })
})

describe('countCalls', () => {
  it('counts who was booked, came, was a fit and bought, with calls not recorded yet set apart', () => {
    expect(countCalls(['won', 'lost', 'open', 'not_fit', 'no_show', null])).toEqual({ booked: 6, showed: 4, fit: 3, won: 1, unsaid: 1 })
    expect(countCalls([])).toEqual({ booked: 0, showed: 0, fit: 0, won: 0, unsaid: 0 })
  })
})
