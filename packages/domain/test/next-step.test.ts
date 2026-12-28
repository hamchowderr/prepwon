import { describe, expect, it } from 'vitest'
import { applyExtraction, askNow, type CallState, endedWithoutStep, type Extraction, minutesLeft, newCall, SET_A_DAY, twoTimes, twoTimesEmail } from '../src/index.ts'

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
