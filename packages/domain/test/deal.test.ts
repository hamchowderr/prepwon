import { describe, expect, it } from 'vitest'
import { parseOutcome, tallyDeals, winRate, winRatesByPlaybook } from '../src/index.ts'

const blank = { stage: '', reason: '', nextStep: '', nextAt: '', value: '' }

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
      outcome: { stage: 'open', reason: null, nextStep: 'Send the follow-up page', nextAt: '2026-12-20', value: null },
    })
  })

  it('reads an amount with a dollar sign and commas', () => {
    const r = parseOutcome({ ...blank, stage: 'won', reason: 'Saw the missed calls', value: '$4,500.50' })
    expect(r).toEqual({ ok: true, outcome: { stage: 'won', reason: 'Saw the missed calls', nextStep: null, nextAt: null, value: 4500.5 } })
  })

  it('refuses a bad amount, a bad date and long text', () => {
    const r = parseOutcome({ stage: 'lost', reason: 'x'.repeat(501), nextStep: '', nextAt: '2026-02-30', value: '-3' })
    expect(r).toEqual({
      ok: false,
      errors: { reason: 'Keep it under 500 characters.', nextAt: 'Pick a date.', value: 'Enter an amount, like 4500.' },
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
        { stage: 'won', value: 4000 },
        { stage: 'won', value: null },
        { stage: 'lost', value: 9000 },
        { stage: 'open', value: 1000 },
      ]),
    ).toEqual({ open: 1, won: 2, lost: 1, rate: 2 / 3, wonValue: 4000 })
  })

  it('groups by playbook, most decided deals first', () => {
    const rows = winRatesByPlaybook([
      { stage: 'won', value: 1, playbook: 'Dental' },
      { stage: 'lost', value: 1, playbook: 'Roofing' },
      { stage: 'won', value: 1, playbook: 'Roofing' },
      { stage: 'open', value: 1, playbook: null },
    ])
    expect(rows.map((r) => [r.playbook, r.won, r.lost, r.open, r.rate])).toEqual([
      ['Roofing', 1, 1, 0, 0.5],
      ['Dental', 1, 0, 0, 1],
      ['No Playbook', 0, 0, 1, null],
    ])
  })
})
