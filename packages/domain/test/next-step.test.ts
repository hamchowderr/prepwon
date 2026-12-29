import { describe, expect, it } from 'vitest'
import { applyExtraction, askNow, type CallState, endedWithoutStep, type Extraction, HALF_TIME, minutesBooked, minutesLeft, newCall, PLAN_SCORE, prospectView, SET_A_DAY, twoTimes, twoTimesEmail } from '../src/index.ts'

const call = (...lines: [rep: boolean, text: string][]): CallState => ({ ...newCall(), transcript: lines.map(([rep, text], i) => ({ speaker: rep ? 'Sam' : 'Dana', rep, text, at: i * 10 })) })
const heard = (s: CallState, nextStep: string | null) =>
  applyExtraction(s, { numbers: [], checks: [], goal: null, gap: null, moneyQuestion: null, pushbacks: [], nextStep, step: 1, askNext: { question: 'Q', reason: 'R', alternates: [] } } satisfies Extraction, s.transcript.length)

describe('setting a day before the time is up', () => {
  const s = call([true, 'Does Thursday at two work?'], [false, 'Yes, that works.'])

  it('asks in the last five minutes and after the end, never without a known end', () => {
    expect([askNow(s, 5), askNow(s, -3)]).toEqual([SET_A_DAY, SET_A_DAY])
    expect([askNow(s, 5.1), askNow(s, null)]).toEqual([null, null])
  })

  it('stops once a day is agreed, in words said by either side', () => {
    const agreed = heard(s, 'Thursday at two')
    expect(agreed.nextStep).toEqual({ quote: 'Thursday at two', at: 10 })
    expect(askNow(agreed, 2)).toBeNull()
    expect(heard(agreed, null).nextStep).toEqual(agreed.nextStep)
    expect(askNow(heard(s, 'Friday at nine'), 2)).toEqual(SET_A_DAY)
    // A call saved before days were heard.
    const { nextStep: _, ...old } = s
    expect(askNow(old, 2)).toEqual(SET_A_DAY)
  })

  it('counts the minutes to the booked end', () => {
    expect(minutesLeft('2027-01-05T10:30:00Z', new Date('2027-01-05T10:25:00Z'))).toBe(5)
    expect([minutesLeft(null, new Date()), minutesLeft('soon', new Date())]).toEqual([null, null])
  })
})

describe('a call that ended with nothing agreed', () => {
  const none = { live: null, review: null, steps: [], deal: null }

  it('goes by the live call, the deal, the review, then the notes', () => {
    expect(endedWithoutStep(none)).toBe(true)
    expect(endedWithoutStep({ ...none, live: { quote: 'Thursday', at: 1 } })).toBe(false)
    expect(endedWithoutStep({ ...none, deal: { stage: 'lost', nextAt: null } })).toBe(false)
    expect(endedWithoutStep({ ...none, deal: { stage: 'open', nextAt: '2027-01-05' } })).toBe(false)
    expect(endedWithoutStep({ ...none, deal: { stage: 'open', nextAt: null } })).toBe(true)
    expect(endedWithoutStep({ ...none, review: { nextStep: { rep: 'a', owner: 'b' } } })).toBe(false)
    // The checked review beats what the notes say.
    expect(endedWithoutStep({ ...none, review: { nextStep: null }, steps: [{ when: 'Thursday' }] })).toBe(true)
    expect(endedWithoutStep({ ...none, steps: [{ when: null }] })).toBe(true)
    expect(endedWithoutStep({ ...none, steps: [{ when: 'Thursday' }] })).toBe(false)
  })

  it('offers the next two weekdays, morning then afternoon', () => {
    const thursday = new Date(2027, 0, 7, 16, 20)
    expect(twoTimes(thursday)).toEqual([new Date(2027, 0, 8, 10), new Date(2027, 0, 11, 14)])
  })

  it('writes the email with the times', () => {
    const { body } = twoTimesEmail('Dana Ortiz', ['Friday at 10', 'Monday at 2'])
    expect(body).toMatch(/^Hi Dana,/)
    expect(body).toContain('- Friday at 10\n- Monday at 2')
    expect(twoTimesEmail(' ', []).body).toMatch(/^Hi,/)
  })
})

describe('questions that take more than half the booked time', () => {
  const s = { ...call([false, 'We miss a lot of calls.']), step: 2 }
  const gap = { lever: 'conv' as const, evidence: 'Calls ring out.' }
  const name = (state: CallState, left: number | null, booked: number | null) => askNow(state, left, booked)?.name

  it('shows once, past half time, and does not come back', () => {
    const at = [16, 15, 14.9, 10, 9.9, 6].map((left) => name(s, left, 30) === HALF_TIME)
    expect(at).toEqual([false, false, true, true, false, false])
  })

  it('names one question: the costliest problem without a gap, the fix with one', () => {
    expect(askNow(s, 14, 30)?.ask).toContain('costs you the most')
    expect(askNow({ ...s, gap }, 14, 30)?.ask).toContain('right place to start')
  })

  it('stays quiet once a fix is picked or the call is past it', () => {
    expect(askNow({ ...s, gap, fix: { quote: 'start there', at: 1 } }, 14, 30)).toEqual(PLAN_SCORE)
    expect(name({ ...s, gap, step: 4 }, 14, 30)).not.toBe(HALF_TIME)
  })

  it('never shows without both booked times, or before anyone speaks', () => {
    expect([name(s, null, null), name(s, 14, null), name(s, null, 30)]).toEqual([undefined, undefined, undefined])
    expect(name({ ...s, transcript: [] }, 14, 30)).toBeUndefined()
    expect(minutesBooked('2027-01-05T10:00:00Z', '2027-01-05T10:30:00Z')).toBe(30)
    expect([minutesBooked(null, '2027-01-05T10:30:00Z'), minutesBooked('2027-01-05T10:00:00Z', null), minutesBooked('2027-01-05T10:30:00Z', '2027-01-05T10:00:00Z')]).toEqual([null, null, null])
  })

  it('gives way to setting a day on a short meeting', () => {
    expect(askNow(s, 4, 10)).toEqual(SET_A_DAY)
  })

  it('never reaches the prospect', () => {
    expect(JSON.stringify(prospectView({ ...s, gap, showMath: true }))).not.toMatch(/half|booked/i)
  })
})
