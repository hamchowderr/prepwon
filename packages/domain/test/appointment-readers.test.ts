import { describe, expect, it } from 'vitest'

import { readZohoAppointment, zohoWallTime } from '../src/appointment-readers.ts'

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
