import type { Client } from '@libsql/client';
import { type CallPushback, type DealStage, PUSHBACK_KINDS, type PushbackKind, type ReviewedPushback, type TeamAnswers } from '@prepwon/domain';

const str = (v: unknown) => (typeof v === 'string' && v ? v : null);
const known = (k: unknown): k is PushbackKind => PUSHBACK_KINDS.includes(k as PushbackKind);

/** What one organisation's calls were met with, and the replies it chose as its own answers. */
export function answerStore(db: Client) {
  return {
    /** Every pushback in the org's reviewed calls, the newest call first. */
    async pushbacks(limit = 500): Promise<CallPushback[]> {
      const { rows } = await db.execute({
        sql: `SELECT n.id, n.booking_id, json_extract(n.review, '$.pushbacks') AS pushbacks, b.starts_at, b.prospect_email,
            json_extract(b.payload, '$.prospectName') AS name, json_extract(r.content, '$.company.name') AS company, d.stage
          FROM call_notes n JOIN bookings b ON b.id = n.booking_id
            LEFT JOIN reports r ON r.booking_id = n.booking_id LEFT JOIN deals d ON d.booking_id = n.booking_id
          WHERE json_array_length(n.review, '$.pushbacks') > 0 ORDER BY b.starts_at DESC, n.id LIMIT ?`,
        args: [limit],
      });
      return rows.flatMap((r) =>
        (JSON.parse(String(r.pushbacks)) as ReviewedPushback[])
          .filter((p) => known(p.kind))
          .map((p) => ({
            ...p,
            callId: String(r.id),
            bookingId: String(r.booking_id),
            who: str(r.company) ?? str(r.name) ?? str(r.prospect_email) ?? 'Unnamed prospect',
            at: str(r.starts_at),
            stage: str(r.stage) as DealStage | null,
          })),
      );
    },

    /** The org's own answers, by kind. */
    async answers(): Promise<TeamAnswers> {
      const { rows } = await db.execute('SELECT kind, answer FROM team_answers');
      return Object.fromEntries(rows.filter((r) => known(r.kind)).map((r) => [r.kind, String(r.answer)]));
    },

    /** Makes a rep's reply the org's answer to that kind, replacing any before it. The words come from the call's review. False when there is no such reply. */
    async save(callId: string, line: number, userId: string, now: Date = new Date()): Promise<boolean> {
      const row = (await db.execute({ sql: "SELECT json_extract(review, '$.pushbacks') AS pushbacks FROM call_notes WHERE id = ?", args: [callId] })).rows[0];
      const found = (JSON.parse(str(row?.pushbacks) ?? '[]') as ReviewedPushback[]).find((p) => p.line === line);
      if (!found?.rep || !known(found.kind)) return false;
      await db.execute({
        sql: `INSERT INTO team_answers (kind, answer, saved_by, saved_at) VALUES (?, ?, ?, ?)
          ON CONFLICT (kind) DO UPDATE SET answer = excluded.answer, saved_by = excluded.saved_by, saved_at = excluded.saved_at`,
        args: [found.kind, found.rep, userId, now.toISOString()],
      });
      return true;
    },

    /** Goes back to the standard question for a kind. */
    async clear(kind: PushbackKind): Promise<void> {
      await db.execute({ sql: 'DELETE FROM team_answers WHERE kind = ?', args: [kind] });
    },
  };
}
