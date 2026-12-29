import { DAILY_ZONE, type DailyCheck } from '../notices/daily.ts';
import { callRep } from './store.ts';

/** How long before a trial ends its rep hears about it. */
const NOTICE_MS = 3 * 86_400_000;

/** Trials about to end, once each. A trial starts the day the prospect accepts; one whose deal was lost is left out. */
export const endingTrials: DailyCheck = async ({ db, now }) => {
  const { rows } = await db.execute({
    sql: `SELECT t.* FROM trials t LEFT JOIN deals d ON d.booking_id = t.booking_id
          WHERE t.ends_at <= ? AND COALESCE(d.stage, '') NOT IN ('lost', 'not_fit') ORDER BY t.ends_at`,
    args: [new Date(now.getTime() + NOTICE_MS).toISOString()],
  });
  const reps = new Map<string, string | null>();
  for (const id of new Set(rows.map((r) => String(r.booking_id)))) reps.set(id, await callRep(db, id));
  return rows.map((r) => {
    const bookingId = String(r.booking_id);
    const ends = new Date(String(r.ends_at));
    const day = ends.toLocaleDateString('en-US', { timeZone: DAILY_ZONE, month: 'long', day: 'numeric' });
    return {
      key: `trial:${bookingId}:${String(r.service_id)}`,
      userId: reps.get(bookingId) ?? null,
      kind: 'trial_ending' as const,
      text: `${String(r.who)}: the ${Number(r.days)}-day trial of ${String(r.service)} ${ends < now ? 'ended' : 'ends'} on ${day}.`,
      link: `/app/report/${bookingId}`,
    };
  });
};
