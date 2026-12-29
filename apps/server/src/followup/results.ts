import { resultsStore } from '@prepwon/db';

import type { DailyCheck } from '../notices/daily.ts';
import { callRep } from './store.ts';

/** How long after a deal is won its rep is asked for the numbers now. */
const WAIT_MS = 30 * 86_400_000;

/** Won deals 30 days on with no number from after the work, once each. A deal won before results were kept counts from its last change. */
export const dueResults: DailyCheck = async ({ db, now }) => {
  const { rows } = await db.execute({
    sql: `SELECT d.booking_id, COALESCE(json_extract(r.content, '$.company.name'), json_extract(b.payload, '$.prospectName'), b.prospect_email, 'A client') AS who
          FROM deals d JOIN bookings b ON b.id = d.booking_id LEFT JOIN reports r ON r.booking_id = d.booking_id LEFT JOIN deal_results k ON k.booking_id = d.booking_id
          WHERE d.stage = 'won' AND COALESCE(k.won_at, d.updated_at) <= ?
          AND NOT EXISTS (SELECT 1 FROM reminders_sent s WHERE s.key = 'results:' || d.booking_id) ORDER BY d.updated_at`,
    args: [new Date(now.getTime() - WAIT_MS).toISOString()],
  });
  const due = [];
  for (const r of rows) {
    const bookingId = String(r.booking_id);
    const { numbers } = await resultsStore(db).read(bookingId);
    if (numbers.some((n) => n.after !== null)) continue;
    due.push({
      key: `results:${bookingId}`,
      userId: await callRep(db, bookingId),
      kind: 'results_due' as const,
      text: numbers.length
        ? `${String(r.who)} said yes a month ago. Ask for their numbers now and add what changed.`
        : `${String(r.who)} said yes a month ago, and no number was kept from the call. Ask for one from before the work and one from now.`,
      link: `/app/report/${bookingId}`,
    });
  }
  return due;
};
