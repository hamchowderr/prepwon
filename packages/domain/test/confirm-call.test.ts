import { describe, expect, it } from 'vitest'
import { askNow, CALL_STEPS, CONFIRM_CALL, CONFIRM_KEYS, type ConfirmFields, confirmedLines, MAX_CONFIRM_NOTE, newCall, NOTHING_CONFIRMED, parseConfirmed, prospectView, repView, settleEarly, type Report, WHO_ELSE, withoutConfirmed, worksheet } from '../src/index.ts'

const typed = (f: Partial<ConfirmFields> = {}): ConfirmFields => ({ ticked: [], notes: {}, count: '', per: 'week', ...f })
const confirmed = (f: Partial<ConfirmFields>) => {
  const r = parseConfirmed(typed(f))
  if (!r.ok) throw new Error(r.error)
  return r.confirmed
}
const full = confirmed({ ticked: ['invite'], notes: { booked: ' Two missed leaks ', decider: 'His brother' }, count: '1,200', per: 'month' })

describe('the confirmation call', () => {
  it('asks the four things', () => {
    expect(CONFIRM_KEYS).toEqual(['booked', 'enquiries', 'decider', 'invite'])
    expect(CONFIRM_CALL.decider.ask).toBe(WHO_ELSE.ask)
  })

  it('ticks whatever has an answer, and keeps a tick with no answer', () => {
    expect(full).toEqual({ ticked: CONFIRM_KEYS, notes: { booked: 'Two missed leaks', decider: 'His brother' }, enquiries: { count: 1200, per: 'month' } })
    expect(confirmed({ ticked: ['decider', 'nonsense'], notes: { booked: '  ' } })).toEqual({ ticked: ['decider'], notes: {}, enquiries: null })
    expect(confirmed({})).toEqual(NOTHING_CONFIRMED)
  })

  it('refuses a count it cannot use and an answer that is too long', () => {
    for (const count of ['0', 'forty', '2.5', '-3', '1000001']) expect(parseConfirmed(typed({ count })).ok, count).toBe(false)
    expect(parseConfirmed(typed({ count: '40', per: 'decade' })).ok).toBe(false)
    expect(parseConfirmed(typed({ ticked: ['enquiries'] }))).toEqual({ ok: false, error: 'Add how many enquiries they get, or untick it.' })
    expect(parseConfirmed(typed({ notes: { booked: 'x'.repeat(MAX_CONFIRM_NOTE + 1) } })).ok).toBe(false)
  })

  it('lists the answers for the live panel', () => {
    expect(confirmedLines(full).map((l) => l.answer)).toEqual(['Two missed leaks', 'About 1,200 a month', 'His brother', null])
    expect(confirmedLines(NOTHING_CONFIRMED)).toEqual([])
  })

  it('never asks who decides again on the call, not as a likely pushback either', () => {
    const before = { ...newCall({ likely: [{ kind: 'decider', why: '' }] }), step: CALL_STEPS.indexOf('Pick The Fix') }
    expect(askNow(before)).toEqual(WHO_ELSE)
    expect(settleEarly(before)).not.toBeNull()
    const after = { ...before, confirmed: confirmedLines(confirmed({ ticked: ['decider'] })) }
    expect(askNow(after)).toBeNull()
    expect(settleEarly(after)).toBeNull()
  })

  it("shows the rep's notes to the rep only", () => {
    const s = { ...newCall({ confirmed: confirmedLines(full) }), showMath: true, showBetter: true }
    expect(repView(s, [], null).confirmed).toHaveLength(4)
    expect(JSON.stringify(prospectView(s))).not.toMatch(/leaks|brother|confirmed/i)
  })

  it('takes the settled questions off the report', () => {
    const report = { questions: [], problems: [], whoElse: { ask: WHO_ELSE.ask, why: '' }, worksheet: worksheet({ playbookId: 'roofing', kind: null }) } as unknown as Report
    const left = withoutConfirmed(report, full)
    expect(left.whoElse).toBeNull()
    expect(left.worksheet!.rows.map((r) => r.key)).toEqual(report.worksheet!.rows.map((r) => r.key).filter((k) => k !== 'leads'))
    expect(withoutConfirmed(report, NOTHING_CONFIRMED)).toEqual(report)
  })
})
