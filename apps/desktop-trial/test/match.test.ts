import { describe, expect, it } from 'vitest'
import { type Answer, type Booking, linkKey, matchBooking } from '../src/match.ts'
import { type LogLine, sightings } from '../src/sightings.ts'

const at = (time: string) => Date.parse(`2027-01-05T${time}:00Z`)
const MEET_A = 'https://meet.google.com/abc-defg-hij'
const MEET_B = 'https://meet.google.com/xyz-wxyz-xyz'
const ZOOM = 'https://us02web.zoom.us/j/81234567890?pwd=secret'
const TEAMS = 'https://teams.microsoft.com/l/meetup-join/19%3ameeting_AbC%40thread.v2/0?context=x'
const booking = (id: string, name: string, start: string, end: string, url: string | null, title = 'Intro call'): Booking => ({
  id, name, title, startsAt: new Date(at(start)).toISOString(), endsAt: new Date(at(end)).toISOString(), url,
})
const dana = booking('dana', 'Dana Ortiz', '17:00', '17:30', MEET_A)
const priya = booking('priya', 'Priya Raman', '17:30', '18:00', MEET_B)

/** A meeting as the log records it: noticed at `time`, its link `linkAfter` seconds later. */
function call({ time, url, linkAfter = 2, title, names = [], platform = 'google-meet' }: { time: string; url?: string; linkAfter?: number; title?: string; names?: string[]; platform?: string }): LogLine[] {
  const window = { id: 'w1', platform }
  return [
    { at: at(time), type: 'detected', window },
    ...(url || title ? [{ at: at(time) + linkAfter * 1000, type: 'updated' as const, window: { ...window, url, title } }] : []),
    ...names.map((name) => ({ at: at(time) + 5000, type: 'name' as const, window, name })),
  ]
}
const answer = (lines: LogLine[], bookings: Booking[], repName = ''): Answer =>
  matchBooking(sightings(lines)[0]!, bookings, { joins: lines.filter((line) => line.type === 'join'), repName })

const match = (bookingId: string, by: 'join' | 'link'): Answer => ({ kind: 'match', bookingId, by })
const suggest = (bookingId: string, by: 'link' | 'time' | 'title' | 'name'): Answer => ({ kind: 'suggest', bookingId, by })
const ask: Answer = { kind: 'ask' }

describe('which booking a call belongs to', () => {
  const twoAtOnce = [dana, booking('sofia', 'Sofia Marchetti', '17:00', '17:30', MEET_B, 'Pricing talk')]
  const cases: [string, LogLine[], Booking[], Answer][] = [
    ['a booked call joined from the calendar', call({ time: '17:00', url: MEET_A }), [dana, priya], match('dana', 'link')],
    ['a booked Zoom call whose link comes without its passcode', call({ time: '17:00', url: 'https://zoom.us/j/81234567890', platform: 'zoom' }), [{ ...dana, url: ZOOM }], match('dana', 'link')],
    ['a booked Teams call', call({ time: '17:00', url: TEAMS.replace('?context=x', ''), platform: 'teams' }), [{ ...dana, url: TEAMS }], match('dana', 'link')],
    ['a call joined some other way, whose link arrives late', call({ time: '17:00', url: `${MEET_A}?authuser=1`, linkAfter: 45 }), [dana, priya], match('dana', 'link')],
    ['a call joined some other way, whose link never arrives', call({ time: '17:00' }), [dana], suggest('dana', 'time')],
    ['a call opened with Join, before any link', [{ at: at('17:00') - 8000, type: 'join', bookingId: 'dana' }, ...call({ time: '17:00' })], twoAtOnce, match('dana', 'join')],
    ['Join pressed on one booking, then another meeting opened', [{ at: at('17:00') - 8000, type: 'join', bookingId: 'dana' }, ...call({ time: '17:00', url: MEET_B })], twoAtOnce, match('sofia', 'link')],
    ['Join pressed long before', [{ at: at('16:50'), type: 'join', bookingId: 'dana' }, ...call({ time: '17:00' })], twoAtOnce, ask],
    ['two bookings at once, with a link', call({ time: '17:00', url: MEET_B }), twoAtOnce, match('sofia', 'link')],
    ['two bookings at once, no link', call({ time: '17:00' }), twoAtOnce, ask],
    ['two bookings at once, told apart by the title', call({ time: '17:00', title: 'Pricing Talk' }), twoAtOnce, suggest('sofia', 'title')],
    ['two bookings at once, told apart by who joined', call({ time: '17:00', names: ['Alex Kim', 'Sofia'] }), twoAtOnce, suggest('sofia', 'name')],
    ['an unbooked call with nothing booked', call({ time: '12:00', url: 'https://meet.google.com/aaa-bbbb-ccc' }), [dana], ask],
    ['an unbooked call while another is booked', call({ time: '17:00', url: 'https://meet.google.com/aaa-bbbb-ccc' }), [dana], ask],
    ['a Teams Call Now, which has no link', call({ time: '12:00', platform: 'teams' }), [dana], ask],
    ['a Teams Call Now while a call is booked', call({ time: '17:05', platform: 'teams' }), [dana], suggest('dana', 'time')],
    ['a late start, with a link', call({ time: '17:50', url: MEET_A }), [dana, priya], match('dana', 'link')],
    ['a late start, no link', call({ time: '17:20' }), [dana], suggest('dana', 'time')],
    ['back to back, the first ran over', call({ time: '17:34' }), [dana, priya], suggest('priya', 'time')],
    ['back to back, the second opened early', call({ time: '17:25' }), [dana, priya], ask],
    ['back to back on one personal link', call({ time: '17:34', url: MEET_A }), [dana, { ...priya, url: MEET_A }], suggest('priya', 'time')],
    ["next week's call on the same link", call({ time: '09:00', url: MEET_A }), [dana], suggest('dana', 'link')],
    ['someone joined under a different name, with a link', call({ time: '17:00', url: MEET_A, names: ['Alex Kim', "Sam's iPhone"] }), [dana], match('dana', 'link')],
    ['someone joined under a different name, no link', call({ time: '17:00', names: ['Alex Kim', "Sam's iPhone"] }), [dana], ask],
    ['only the rep is in the meeting so far', call({ time: '17:00', names: ['Alex Kim'] }), [dana], suggest('dana', 'time')],
  ]
  it.each(cases)('%s', (_, lines, bookings, expected) => {
    expect(answer(lines, bookings, 'Alex Kim')).toEqual(expected)
  })
})

describe('linkKey', () => {
  it.each([
    ['https://meet.google.com/ABC-defg-hij/', 'abc-defg-hij'],
    ['https://zoom.us/wc/join/81234567890', '81234567890'],
    ['https://acme.zoom.us/wc/81234567890/start', '81234567890'],
    ['https://teams.live.com/meet/9312345678901?p=x', '9312345678901'],
    [TEAMS, '19:meeting_AbC@thread.v2'],
  ])('reads the meeting from %s', (url, id) => expect(linkKey(url)?.id).toBe(id))
  it.each(['https://acme.zoom.us/my/dana', 'https://zoom.us.example.com/j/81234567890', 'https://meet.google.com/%zz', 'not a link', null])('gives nothing for %s', (url) => expect(linkKey(url)).toBeNull())
  it('does not compare the two forms of a Teams link', () => {
    const lines = call({ time: '17:00', url: 'https://teams.microsoft.com/meet/2412345678901', platform: 'teams' })
    expect(answer(lines, [{ ...dana, url: TEAMS }])).toEqual(suggest('dana', 'time'))
  })
})
