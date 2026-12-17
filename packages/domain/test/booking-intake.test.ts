import { describe, expect, it } from 'vitest'

import { BOOKING_TOOLS, bookingToolName, flattenDelivery, guessMapping, isPersonalEmail, normalizeSite, readDelivery, valueAt } from '../src/booking-intake.ts'

const body = {
  invitee: { email: 'Dana@RidgeRoofing.example', name: 'Dana Ortiz' },
  start_time: '2026-12-18T09:00:00-08:00',
  location: { join_url: 'https://us02web.zoom.us/j/123' },
  answers: [{ question: 'Website', answer: 'www.ridgeroofing.example/' }],
}

describe('booking intake', () => {
  it('flattens a delivery into paths and values', () => {
    expect(flattenDelivery(body)).toEqual([
      { path: 'invitee.email', value: 'Dana@RidgeRoofing.example' },
      { path: 'invitee.name', value: 'Dana Ortiz' },
      { path: 'start_time', value: '2026-12-18T09:00:00-08:00' },
      { path: 'location.join_url', value: 'https://us02web.zoom.us/j/123' },
      { path: 'answers.0.question', value: 'Website' },
      { path: 'answers.0.answer', value: 'www.ridgeroofing.example/' },
    ])
    expect(valueAt(body, 'answers.0.answer')).toBe('www.ridgeroofing.example/')
    expect(valueAt(body, 'answers.9.answer')).toBeNull()
  })

  it('guesses fields by key name and value', () => {
    expect(guessMapping(flattenDelivery(body))).toEqual({
      prospectEmail: 'invitee.email',
      prospectName: 'invitee.name',
      meetingUrl: 'location.join_url',
      startAt: 'start_time',
    })
  })

  it('reads a booking, taking the website from a work email when no field gives one', () => {
    const result = readDelivery(body, guessMapping(flattenDelivery(body)))
    expect(result).toEqual({
      ok: true,
      booking: {
        prospectEmail: 'dana@ridgeroofing.example',
        prospectName: 'Dana Ortiz',
        website: 'https://ridgeroofing.example',
        meetingUrl: 'https://us02web.zoom.us/j/123',
        startAt: '2026-12-18T17:00:00.000Z',
      },
    })
    const mapped = readDelivery(body, { ...guessMapping(flattenDelivery(body)), website: 'answers.0.answer' })
    expect(mapped.ok && mapped.booking.website).toBe('https://www.ridgeroofing.example')
  })

  it('names what is missing, and never takes a personal email domain as the website', () => {
    const personal = { ...body, invitee: { email: 'dana@gmail.com', name: 'Dana' }, start_time: '2026-12-18 09:00' }
    expect(readDelivery(personal, guessMapping(flattenDelivery(personal)))).toEqual({ ok: false, missing: ['website', 'startAt'] })
    expect(isPersonalEmail('a@Gmail.com')).toBe(true)
    expect(isPersonalEmail('a@acme.com')).toBe(false)
  })

  it('keeps a booking with no meeting link, and never takes a non-https link as one', () => {
    const phone = { ...body, event: { start_time: '2026-12-18T17:00:00Z', location: '+1 555 0100' } }
    const mapping = { ...guessMapping(flattenDelivery(body)), meetingUrl: 'event.location', startAt: 'event.start_time' }
    const read = readDelivery(phone, mapping)
    expect(read.ok && read.booking.meetingUrl).toBe('')
    const plain = readDelivery({ ...phone, event: { ...phone.event, location: 'http://zoom.us/j/1' } }, mapping)
    expect(plain.ok && plain.booking.meetingUrl).toBe('')
  })

  it('normalises a website and refuses what is not one', () => {
    expect(normalizeSite('http://acme.com/')).toBe('https://acme.com')
    expect(normalizeSite('acme')).toBeNull()
    expect(normalizeSite('mailto:a@acme.com')).toBeNull()
  })

  it('lists the nine ready-made booking tools plus any other, each named once', () => {
    expect(BOOKING_TOOLS).toHaveLength(10)
    expect(new Set(BOOKING_TOOLS.map((t) => t.id)).size).toBe(10)
    expect(bookingToolName('calcom')).toBe('Cal.com')
    expect(bookingToolName('nope')).toBeNull()
    expect(bookingToolName(null)).toBeNull()
  })
})
