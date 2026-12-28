import { type CallReview, nextOffer, type ServiceOption } from '@prepwon/domain';

import { draftLaterEmail, type LaterDeps } from '../followup/later.ts';
import { followUpStore } from '../followup/store.ts';
import type { DailyCheck } from './daily.ts';
import { companyOf, holderOf } from './deal.ts';

/** How long after a win the next service is suggested: time to deliver the first one. */
const WEEKS = 4;

/**
 * Clients won four weeks ago with a gap from their first call that nothing
 * they bought works on. Each win gives one suggestion. What they bought is
 * read from their shared follow-up pages, so a win without one gives none.
 */
export function nextOffers(deps: LaterDeps): DailyCheck {
  return async ({ db, orgId, now }) => {
    const { rows } = await db.execute({
      sql: `SELECT b.id, b.payload, b.prospect_email, d.updated_by, r.content AS report,
              (SELECT n.review FROM call_notes n WHERE n.booking_id = b.id AND n.review IS NOT NULL ORDER BY n.created_at DESC LIMIT 1) AS review
            FROM deals d JOIN bookings b ON b.id = d.booking_id JOIN follow_ups f ON f.booking_id = b.id LEFT JOIN reports r ON r.booking_id = b.id
            WHERE d.stage = 'won' AND b.hidden IS NULL AND f.status = 'published' AND datetime(COALESCE(f.accepted_at, d.updated_at)) <= datetime(?)
              AND NOT EXISTS (SELECT 1 FROM reminders_sent s WHERE s.key = 'next-offer:' || b.id)
            ORDER BY b.id`,
      args: [new Date(now.getTime() - WEEKS * 7 * 86_400_000).toISOString()],
    });
    if (!rows.length) return [];
    const services = (await db.execute('SELECT id, name, does, lever, price, monthly FROM services')).rows as unknown as (ServiceOption & { does: string })[];
    const store = followUpStore(db, deps.files, orgId);
    /** Everything on the pages of every deal won with this person: both ways to start when they never picked one. */
    const boughtBy = async (id: string, email: unknown) => {
      const wins = await db.execute({
        sql: `SELECT b.id FROM bookings b JOIN deals d ON d.booking_id = b.id AND d.stage = 'won' WHERE b.id = ? OR lower(b.prospect_email) = lower(?)`,
        args: [id, typeof email === 'string' ? email : null],
      });
      return (await Promise.all(wins.rows.map((w) => store.read(String(w.id))))).flatMap((f) => (f?.status === 'published' ? [...f.page.lines, ...(f.page.second?.lines ?? [])] : []));
    };
    const due = await Promise.all(
      rows.map(async (r) => {
        const id = String(r.id);
        const review = typeof r.review === 'string' ? (JSON.parse(r.review) as CallReview) : null;
        const confirmed = (review?.problems ?? []).flatMap((p) => (p.found ? [{ lever: p.lever, text: p.text, said: p.found.owner }] : []));
        const next = confirmed.length ? nextOffer(confirmed, await boughtBy(id, r.prospect_email), services) : null;
        if (!next) return null;
        const { service, gap, notBought } = next;
        const userId = await holderOf(r.updated_by, () => store.rep(id));
        const said = confirmed.find((c) => c.text === gap.text)!.said;
        return {
          key: `next-offer:${id}`,
          userId,
          kind: 'next_offer' as const,
          text: `${companyOf(r)} may be ready for one more service. They described a problem on the first call that nothing they bought works on. An email is ready to send.`,
          link: `/app/report/${id}`,
          prepare: () =>
            draftLaterEmail(deps, db, orgId, id, {
              kind: 'next_offer',
              services: notBought.map((s) => ({ name: s.name, does: services.find((x) => x.id === s.id)!.does })),
              userId,
              task: `They became a client ${WEEKS} weeks ago or more. Suggest the one listed service that best solves this problem from the first call, by its name: ${gap.text} The owner said: "${said}" Ask if they want to talk about it. Do not say how the work so far is going.`,
              plain: {
                subject: 'One more thing from our first call',
                body: `On our first call you described a problem we have not worked on yet. ${service.name} is what we would use for it.\n\nWould you like me to show you how it would work for you?`,
              },
            }),
        };
      }),
    );
    return due.filter((d) => d !== null);
  };
}
