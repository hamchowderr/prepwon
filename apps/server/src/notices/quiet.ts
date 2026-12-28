import type { Report } from '@prepwon/domain';

import { draftLaterEmail, type LaterDeps } from '../followup/later.ts';
import { followUpStore } from '../followup/store.ts';
import type { DailyCheck } from './daily.ts';

/** A page this many days old with no accept has gone quiet. */
const PAGE_DAYS = 5;

const dayText = (day: string) => new Date(`${day}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });

/**
 * Open deals nobody has moved: the next step's day has passed, or, when no
 * day was set, the page has been out five days with no accept. Each day a rep
 * sets gives one notice, and so does each page.
 */
export function quietDeals(deps: LaterDeps): DailyCheck {
  return async ({ db, orgId, now, today }) => {
    const { rows } = await db.execute({
      sql: `SELECT b.id, b.payload, b.prospect_email, d.next_step, d.next_at, d.updated_by, r.content AS report
            FROM bookings b LEFT JOIN deals d ON d.booking_id = b.id LEFT JOIN follow_ups f ON f.booking_id = b.id LEFT JOIN reports r ON r.booking_id = b.id
            WHERE b.cancelled_at IS NULL AND b.hidden IS NULL AND COALESCE(d.stage, 'open') = 'open' AND f.accepted_at IS NULL
              AND CASE WHEN d.next_at IS NOT NULL THEN d.next_at < ? ELSE f.status = 'published' AND datetime(f.published_at) <= datetime(?) END
            ORDER BY b.id`,
      args: [today, new Date(now.getTime() - PAGE_DAYS * 86_400_000).toISOString()],
    });
    return Promise.all(
      rows.map(async (r) => {
        const id = String(r.id);
        const day = typeof r.next_at === 'string' ? r.next_at : null;
        const step = typeof r.next_step === 'string' ? r.next_step : null;
        const company = (typeof r.report === 'string' && (JSON.parse(r.report) as Partial<Report>).company?.name) || (JSON.parse(String(r.payload)) as { prospectName?: string }).prospectName || String(r.prospect_email ?? 'A prospect');
        const holder = typeof r.updated_by === 'string' && r.updated_by !== 'prospect' ? r.updated_by : null;
        const userId = holder ?? (await followUpStore(db, deps.files, orgId).rep(id));
        return {
          key: day ? `quiet:${id}:${day}` : `quiet:${id}:page`,
          userId,
          kind: 'deal_quiet' as const,
          text: day ? `${company} has gone quiet. The next step was due ${dayText(day)}. A new email is ready to send.` : `${company} has not accepted the page after ${PAGE_DAYS} days. A new email is ready to send.`,
          link: `/app/report/${id}`,
          prepare: () =>
            draftLaterEmail(deps, db, orgId, id, {
              kind: 'quiet',
              userId,
              task: day ? `The next step was due and nothing has happened since${step ? `: ${step.replace(/[<>]/g, '')}` : ''}. Restart the talk from a new angle.` : 'They got the page days ago and have not answered. Give them a new reason to look, from what they said.',
              plain: { subject: 'Is this still on your list?', body: 'I went back over my notes from our call. Is what we talked about still something you want to sort out?\n\nIf the timing changed, tell me what works for you.' },
            }),
        };
      }),
    );
  };
}
