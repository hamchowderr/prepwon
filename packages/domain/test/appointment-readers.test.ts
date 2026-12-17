import { describe, expect, it } from 'vitest'

import { readAcuityAppointment, readHubspotMeeting, readZohoAppointment, zohoWallTime } from '../src/appointment-readers.ts'

/** A Zoho Bookings appointment as ZOHO_BOOKINGS_LIST_APPOINTMENTS returns it, with form answers. */
const appointment = (over: Record<string, unknown> = {}) => ({
  booking_id: '#ZB-0042',
  status: 'UPCOMING',
  customer_name: 'Ada Example',
  customer_email: 'ada@example.com',
  start_time: '20-Dec-2026 10:00:00',
  iso_start_time: '2026-12-20T10:00:00-08:00',
  time_zone: 'America/Los_Angeles',
  service_name: 'Discovery Call',
  customer_more_info: { 'Company Website': 'acme-dental.com' },
  ...over,
})

describe('Zoho Bookings appointments', () => {
  it('reads a booked appointment with its form answer as the website', () => {
    const read = readZohoAppointment(appointment())!
    expect(read.event).toBe('created')
    expect(read.toolBookingId).toBe('zoho:#ZB-0042')
    expect(read.result).toEqual({
      ok: true,
      booking: {
        prospectEmail: 'ada@example.com',
        prospectName: 'Ada Example',
        website: 'https://acme-dental.com',
        meetingUrl: '',
        startAt: '2026-12-20T18:00:00.000Z',
        bookingId: 'zoho:#ZB-0042',
      },
    })
  })

  it('falls back to the local start time in the appointment zone', () => {
    const read = readZohoAppointment(appointment({ iso_start_time: undefined }))!
    expect(read.result.ok && read.result.booking.startAt).toBe('2026-12-20T18:00:00.000Z')
  })

  it('uses the work email domain when the form asks no website, and a video link from the answers', () => {
    const read = readZohoAppointment(
      appointment({ customer_email: 'pat@brightsmile.com', customer_more_info: [{ label: 'Meeting', value: 'https://us02web.zoom.us/j/123' }] }),
    )!
    expect(read.result.ok && read.result.booking).toMatchObject({ website: 'https://brightsmile.com', meetingUrl: 'https://us02web.zoom.us/j/123' })
  })

  it('cancels on a cancelled appointment and leaves finished ones alone', () => {
    expect(readZohoAppointment(appointment({ status: 'CANCEL' }))!.event).toBe('cancelled')
    expect(readZohoAppointment(appointment({ status: 'COMPLETED' }))!.event).toBe('ignored')
    expect(readZohoAppointment(appointment({ status: 'NO_SHOW' }))!.event).toBe('ignored')
  })

  it('says what is missing and skips rows with no booking id', () => {
    const read = readZohoAppointment(appointment({ customer_email: 'pat@gmail.com', customer_more_info: {} }))!
    expect(read.result).toEqual({ ok: false, missing: ['website'] })
    expect(readZohoAppointment({ status: 'UPCOMING' })).toBeNull()
    expect(readZohoAppointment('nope')).toBeNull()
  })

  it('reads Zoho wall times', () => {
    expect(zohoWallTime('05-Jan-2027 09:15:00')).toBe('2027-01-05T09:15:00')
    expect(zohoWallTime('5-jan-2027 09:15')).toBe('2027-01-05T09:15:00')
    expect(zohoWallTime('2027-01-05 09:15')).toBeNull()
  })
})

/** A HubSpot Meetings booking as the meetings search returns it, with its contact. */
const meeting = (props: Record<string, unknown> = {}, contact: Record<string, unknown> = {}, extra: Record<string, unknown> = {}) => ({
  meeting: {
    id: '9001',
    archived: false,
    properties: {
      hs_meeting_title: 'Discovery Call',
      hs_meeting_start_time: '2026-12-20T18:00:00Z',
      hs_meeting_outcome: 'SCHEDULED',
      hs_meeting_external_url: 'https://us02web.zoom.us/j/123',
      hs_meeting_source: 'MEETINGS_PUBLIC',
      ...props,
    },
    ...extra,
  },
  contact: { properties: { email: 'ada@acme-dental.test', firstname: 'Ada', lastname: 'Example', website: 'acme-dental.test', ...contact } },
})

describe('HubSpot Meetings bookings', () => {
  it('reads a scheduled meeting with its contact, website and video link', () => {
    const read = readHubspotMeeting(meeting())!
    expect(read.event).toBe('created')
    expect(read.toolBookingId).toBe('hubspot:9001')
    expect(read.result).toEqual({
      ok: true,
      booking: expect.objectContaining({
        prospectEmail: 'ada@acme-dental.test',
        prospectName: 'Ada Example',
        website: 'https://acme-dental.test',
        meetingUrl: 'https://us02web.zoom.us/j/123',
        startAt: '2026-12-20T18:00:00.000Z',
      }),
    })
  })

  it('reads epoch-millisecond start times and a video link in the location', () => {
    const read = readHubspotMeeting(meeting({ hs_meeting_start_time: String(Date.parse('2026-12-21T17:30:00Z')), hs_meeting_external_url: null, hs_meeting_location: 'https://meet.google.com/abc-defg-hij' }))!
    expect(read.result).toEqual({ ok: true, booking: expect.objectContaining({ startAt: '2026-12-21T17:30:00.000Z', meetingUrl: 'https://meet.google.com/abc-defg-hij' }) })
  })

  it('cancels on a cancelled outcome or an archived meeting, and leaves held meetings alone', () => {
    expect(readHubspotMeeting(meeting({ hs_meeting_outcome: 'CANCELED' }))!.event).toBe('cancelled')
    expect(readHubspotMeeting(meeting({}, {}, { archived: true }))!.event).toBe('cancelled')
    expect(readHubspotMeeting(meeting({ hs_meeting_outcome: 'COMPLETED' }))!.event).toBe('ignored')
    expect(readHubspotMeeting(meeting({ hs_meeting_outcome: 'NO_SHOW' }))!.event).toBe('ignored')
  })

  it('has nothing to read without a meeting id', () => {
    expect(readHubspotMeeting({ meeting: { properties: {} } })).toBeNull()
    expect(readHubspotMeeting(null)).toBeNull()
  })
})

/** An Acuity appointment as ACUITY_SCHEDULING_LIST_APPOINTMENTS returns it, with intake form answers. */
const acuity = (over: Record<string, unknown> = {}, canceled = false) => ({
  canceled,
  appointment: {
    id: 1234567,
    first_name: 'Ada',
    last_name: 'Example',
    email: 'ada@example.com',
    datetime: '2026-12-20T10:00:00-0800',
    timezone: 'America/Los_Angeles',
    location: 'https://us02web.zoom.us/j/555',
    forms: [{ id: 1, name: 'Intake', values: [{ name: 'Business website', value: 'acme-dental.test', field_id: 9 }] }],
    ...over,
  },
})

describe('Acuity appointments', () => {
  it('reads a booked appointment with its form website, video link and UTC start', () => {
    const read = readAcuityAppointment(acuity())!
    expect(read.event).toBe('created')
    expect(read.toolBookingId).toBe('acuity:1234567')
    expect(read.result).toEqual({
      ok: true,
      booking: expect.objectContaining({
        prospectEmail: 'ada@example.com',
        prospectName: 'Ada Example',
        website: 'https://acme-dental.test',
        meetingUrl: 'https://us02web.zoom.us/j/555',
        startAt: '2026-12-20T18:00:00.000Z',
      }),
    })
  })

  it('cancels a row from the cancelled list and finds a video link among the answers', () => {
    const read = readAcuityAppointment(acuity({ location: 'Phone', forms: [{ values: [{ name: 'Zoom link', value: 'https://acme.zoom.us/j/9' }, { name: 'Website', value: 'acme-dental.test' }] }] }, true))!
    expect(read.event).toBe('cancelled')
    expect(read.result).toEqual({ ok: true, booking: expect.objectContaining({ meetingUrl: 'https://acme.zoom.us/j/9', website: 'https://acme-dental.test' }) })
  })

  it('has nothing to read without an appointment id', () => {
    expect(readAcuityAppointment({ appointment: { email: 'a@b.test' } })).toBeNull()
    expect(readAcuityAppointment(undefined)).toBeNull()
  })
})
