import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { READERS, type ReadyTool, readerFor, websiteFromAnswers, zonedToUtc } from '../src/booking-readers.ts'

/** Each tool's documented new-booking delivery, with a website question added. */
const sample = (tool: ReadyTool): Record<string, any> =>
  JSON.parse(readFileSync(join(import.meta.dirname, 'fixtures', 'booking', `${tool}.json`), 'utf8'))

const expected: Record<ReadyTool, { email: string; name: string; meeting: string; start: string; id: string }> = {
  calcom: { email: 'guest@example.com', name: 'Guest User', meeting: 'https://video.example.com/meeting-room-id', start: '2026-12-18T17:00:00.000Z', id: 'calcom:unique-booking-id' },
  calendly: { email: 'test@example.com', name: 'John Doe', meeting: 'https://us02web.zoom.us/j/1234567890', start: '2026-12-18T17:00:00.000Z', id: 'calendly:https://api.calendly.com/scheduled_events/AAAAAAAAAAAAAAAA/invitees/AAAAAAAAAAAAAAAA' },
  savvycal: { email: 'pat@example.com', name: 'Pat Example', meeting: 'https://zoom.us/j/1234567890', start: '2026-07-06T14:00:00.000Z', id: 'savvycal:event_01J5KC2G3MHPCECSQ6KM6FMDPC' },
  tidycal: { email: 'ada@example.com', name: 'Ada Lovelace', meeting: 'https://zoom.us/j/949494949494', start: '2026-10-28T16:00:00.000Z', id: 'tidycal:101' },
  fluentbooking: { email: 'ada@example.com', name: 'Ada Example', meeting: 'https://meet.google.com/abc-defg-hij', start: '2026-12-20T16:00:00.000Z', id: 'fluentbooking:100' },
  gohighlevel: { email: 'jordan@example.com', name: 'Jordan Example', meeting: 'https://meet.google.com/abc-defg-hij', start: '2026-12-20T15:00:00.000Z', id: 'gohighlevel:0007BWpSzSwfiuSl0tR2' },
}

describe('ready-made booking readers', () => {
  for (const tool of Object.keys(READERS) as ReadyTool[]) {
    it(`reads every field of a ${tool} booking with no mapping`, () => {
      const read = READERS[tool].read(sample(tool))!
      expect(read.event).toBe('created')
      expect(read.result).toEqual({
        ok: true,
        booking: {
          prospectEmail: expected[tool].email,
          prospectName: expected[tool].name,
          website: 'https://ridgeroofing.example',
          meetingUrl: expected[tool].meeting,
          startAt: expected[tool].start,
          bookingId: expected[tool].id,
        },
      })
      expect(read.toolBookingId).toBe(expected[tool].id)
    })
  }

  it('reads moves and cancels where the tool sends them', () => {
    const cal = sample('calcom')
    expect(READERS.calcom.read({ ...cal, triggerEvent: 'BOOKING_RESCHEDULED', payload: { ...cal.payload, uid: 'new', rescheduleUid: 'old' } })).toMatchObject({
      event: 'moved',
      toolBookingId: 'calcom:new',
      replaces: 'calcom:old',
    })
    expect(READERS.calcom.read({ ...cal, triggerEvent: 'BOOKING_CANCELLED' })!.event).toBe('cancelled')

    const cy = sample('calendly')
    expect(READERS.calendly.read({ ...cy, event: 'invitee.created', payload: { ...cy.payload, old_invitee: 'https://api.calendly.com/x/old' } })).toMatchObject({
      event: 'moved',
      replaces: 'calendly:https://api.calendly.com/x/old',
    })
    expect(READERS.calendly.read({ ...cy, event: 'invitee.canceled', payload: { ...cy.payload, rescheduled: false } })!.event).toBe('cancelled')
    // The cancel half of a Calendly reschedule is not a cancel: the new booking carries the move.
    expect(READERS.calendly.read({ ...cy, event: 'invitee.canceled', payload: { ...cy.payload, rescheduled: true } })!.event).toBe('ignored')

    const sv = sample('savvycal')
    expect(READERS.savvycal.read({ ...sv, type: 'event.rescheduled' })!.event).toBe('moved')
    expect(READERS.savvycal.read({ ...sv, type: 'event.canceled' })!.event).toBe('cancelled')
    expect(READERS.savvycal.read({ ...sv, type: 'event.requested' })!.event).toBe('ignored')

    const td = sample('tidycal')
    expect(READERS.tidycal.read({ ...td, type: 'booking.rescheduled' })!.event).toBe('moved')
    expect(READERS.tidycal.read({ ...td, type: 'booking.cancelled' })!.event).toBe('cancelled')

    const fb = sample('fluentbooking')
    expect(READERS.fluentbooking.read({ booking: { ...fb.booking, status: 'cancelled' } })!.event).toBe('cancelled')
    expect(READERS.fluentbooking.read({ booking: { ...fb.booking, id: 101, parent_id: 100 } })).toMatchObject({ event: 'moved', replaces: 'fluentbooking:100' })

    const gh = sample('gohighlevel')
    expect(READERS.gohighlevel.read({ ...gh, calendar: { ...gh.calendar, appoinmentStatus: 'cancelled' } })!.event).toBe('cancelled')
  })

  it('reads an older SavvyCal webhook body too', () => {
    const sv = sample('savvycal')
    expect(READERS.savvycal.read({ type: 'event.created', payload: sv.data.event })!.result.ok).toBe(true)
  })

  it('answers null for a body that is not the tool’s', () => {
    for (const reader of Object.values(READERS)) expect(reader.read({ hello: 'world' })).toBeNull()
  })

  it('finds the tool by id, and none for tools without a reader', () => {
    expect(readerFor('calcom')?.tool).toBe('calcom')
    expect(readerFor('acuity')).toBeNull()
    expect(readerFor(null)).toBeNull()
  })
})

describe('website from form answers', () => {
  it('prefers a question about the website, then any answer that is an address', () => {
    expect(websiteFromAnswers([{ label: 'Company size', value: '11-50' }, { label: 'Your website', value: 'acme.example' }])).toBe('https://acme.example')
    expect(websiteFromAnswers([{ label: 'Anything else?', value: 'www.acme.example' }])).toBe('https://www.acme.example')
    expect(websiteFromAnswers([{ label: 'Goals', value: 'more leads.' }])).toBeNull()
  })
})

describe('local times in a zone', () => {
  it('turns a wall time in an IANA zone into UTC, daylight saving included', () => {
    expect(zonedToUtc('2026-12-20T10:00:00', 'America/New_York')).toBe('2026-12-20T15:00:00.000Z')
    expect(zonedToUtc('2026-07-01 10:00', 'America/New_York')).toBe('2026-07-01T14:00:00.000Z')
    expect(zonedToUtc('2026-07-01T10:00:00', 'Asia/Kolkata')).toBe('2026-07-01T04:30:00.000Z')
    expect(zonedToUtc('2026-07-01T10:00:00', 'Not/AZone')).toBeNull()
    expect(zonedToUtc('tomorrow', 'UTC')).toBeNull()
  })
})
