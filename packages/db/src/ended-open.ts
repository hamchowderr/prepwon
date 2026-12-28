import type { Client } from '@libsql/client'
import { type CallReview, endedWithoutStep, type NextStep } from '@prepwon/domain'

const parse = <T>(v: unknown): T | null => (typeof v === 'string' ? (JSON.parse(v) as T) : null)

/** Whether a booking's newest call has notes and ended with nothing definite to do next. */
export async function endedOpen(db: Client, bookingId: string): Promise<boolean> {
  const r = (
    await db.execute({
      sql: `SELECT n.notes, n.review, json_extract(l.state, '$.nextStep') AS live, d.stage, d.next_at
            FROM call_notes n LEFT JOIN live_calls l ON l.id = n.id LEFT JOIN deals d ON d.booking_id = n.booking_id
            WHERE n.booking_id = ? AND n.notes IS NOT NULL ORDER BY n.updated_at DESC LIMIT 1`,
      args: [bookingId],
    })
  ).rows[0]
  return (
    !!r &&
    endedWithoutStep({
      live: parse<NextStep>(r.live),
      review: parse<CallReview>(r.review),
      steps: parse<{ nextSteps?: { when: string | null }[] }>(r.notes)?.nextSteps ?? [],
      deal: typeof r.stage === 'string' ? { stage: r.stage, nextAt: (r.next_at as string | null) ?? null } : null,
    })
  )
}
