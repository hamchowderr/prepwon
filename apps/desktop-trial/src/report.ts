/** What the trial found, one row per meeting it saw. */
import { type Booking, type JoinPress, matchBooking } from './match.ts'
import { type LogLine, sightings } from './sightings.ts'

const after = (ms: number | null) => (ms === null ? 'never' : `${(ms / 1000).toFixed(1)}s`)

export function report(lines: LogLine[], bookings: Booking[], repName: string) {
  const joins: JoinPress[] = lines.filter((line) => line.type === 'join')
  return sightings(lines).map((seen) => {
    const answer = matchBooking(seen, bookings, { joins, repName })
    const booking = answer.kind === 'ask' ? null : bookings.find((b) => b.id === answer.bookingId)
    return {
      at: new Date(seen.detectedAt).toLocaleTimeString(),
      app: seen.platform ?? seen.program ?? 'unknown',
      link: after(seen.urlAfter),
      title: after(seen.titleAfter),
      names: seen.names.length,
      answer: answer.kind === 'ask' ? 'ask the rep' : `${answer.kind} ${booking?.name} (${answer.by})`,
    }
  })
}
