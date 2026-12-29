import { liveCallOf } from '@prepwon/db';
import { fmt, NUMBER_KEYS, NUMBER_NAMES, payUrlOn } from '@prepwon/domain';

import type { PayLinksFor } from '../followup/pay.ts';
import { followUpStore, type PageFiles } from '../followup/store.ts';
import { DAILY_ZONE, type DailyCheck } from './daily.ts';
import { companyOf } from './deal.ts';

const DAY = 86_400_000;
/** A page accepted this many days ago should have been paid. */
const WAIT_DAYS = 3;
/** Stripe is not asked about a page accepted longer ago than this. */
const STOP_DAYS = 60;

const parse = <T>(v: unknown) => (typeof v === 'string' ? (JSON.parse(v) as Partial<T>) : null);
const cut = (t: string) => (t.length > 160 ? `${t.slice(0, 159).trimEnd()}…` : t);

/**
 * Accepted pages whose pay link nobody has paid. A Stripe link is looked up
 * each morning, so the page also shows when it was paid; a rep marks their own
 * link. After three days the rep gets one notice, with what the owner said on
 * the call. When Stripe does not answer nothing is said, and the next morning asks again.
 */
export function unpaidDeals({ files, payLinks }: { files: PageFiles; payLinks: PayLinksFor | null }): DailyCheck {
  return async ({ db, orgId, now }) => {
    const { rows } = await db.execute({
      sql: `SELECT b.id, b.payload, b.prospect_email, f.accepted_at, r.content AS report,
              (SELECT notes FROM call_notes n WHERE n.booking_id = b.id ORDER BY n.updated_at DESC LIMIT 1) AS notes
            FROM follow_ups f JOIN bookings b ON b.id = f.booking_id LEFT JOIN deals d ON d.booking_id = b.id LEFT JOIN reports r ON r.booking_id = b.id
            WHERE f.accepted_at IS NOT NULL AND f.paid_at IS NULL AND f.pay_url IS NOT NULL AND datetime(f.accepted_at) > datetime(?)
              AND b.hidden IS NULL AND COALESCE(d.stage, 'won') NOT IN ('lost', 'not_fit')
            ORDER BY f.accepted_at`,
      args: [new Date(now.getTime() - STOP_DAYS * DAY).toISOString()],
    });
    const store = followUpStore(db, files, orgId, () => now);
    let maker: ReturnType<PayLinksFor> | undefined;

    /** Whether the link is known to be unpaid; what Stripe says was paid is saved. */
    const unpaid = async (id: string, linkId: string | null) => {
      const stripe = await (maker ??= payLinks?.(orgId) ?? Promise.resolve(null));
      if (!stripe || !linkId) return false;
      const status = await stripe.status(linkId);
      if (status === 'paid') await store.setPaid(id, true);
      return status === 'unpaid';
    };

    const due = [];
    for (const r of rows) {
      const id = String(r.id);
      const page = await store.read(id);
      if (!page?.pay || !payUrlOn(page.pay, page.page)) continue;
      try {
        if (page.pay.source === 'stripe' && !(await unpaid(id, page.pay.linkId))) continue;
      } catch (error) {
        console.error(`[DAILY] asking Stripe about ${id} failed: ${error instanceof Error ? error.message : String(error)}`);
        continue;
      }
      const accepted = new Date(String(r.accepted_at));
      if (now.getTime() - accepted.getTime() < WAIT_DAYS * DAY) continue;

      const call = await liveCallOf(db, id);
      const problem = call?.problem?.quote ?? call?.gap?.evidence ?? parse<{ problems: string[] }>(r.notes)?.problems?.[0];
      const numbers = NUMBER_KEYS.flatMap((k) => (call?.said[k] ? [`${NUMBER_NAMES[k]} ${fmt(k, call.said[k].value)}`] : [])).slice(0, 3);
      due.push({
        key: `unpaid:${id}`,
        userId: await store.rep(id),
        kind: 'unpaid' as const,
        text: [
          `${companyOf(r)} accepted your plan on ${accepted.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: DAILY_ZONE })} and has not paid yet. Call them and ask what is in the way.`,
          problem && `The problem they told you: ${cut(problem).replace(/[.\s]+$/, '')}.`,
          numbers.length > 0 && `Their numbers: ${numbers.join(', ')}.`,
        ]
          .filter(Boolean)
          .join(' '),
        link: `/app/report/${id}`,
      });
    }
    return due;
  };
}
