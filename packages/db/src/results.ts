import type { Client } from '@libsql/client';
import { bestResult, type CallState, type DealResults, matchPlaybook, NUMBER_KEYS, type PastWork, PLAYBOOK_TEMPLATES, type ResultNumber, resultSentence } from '@prepwon/domain';

import { lastCallFor, liveCallOf } from './last-call.ts';
import { pastWorkInput, pastWorkStore } from './past-work.ts';

const dayOf = (at: string) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(at));

/** What changed for won clients: their numbers from the call, and the ones the rep adds later. */
export function resultsStore(db: Client, now: () => Date = () => new Date()) {
  /** What the owner said on this booking's call, then on earlier calls with them, each with its day. */
  async function fromCalls(bookingId: string): Promise<ResultNumber[]> {
    const startsAt = (await db.execute({ sql: 'SELECT starts_at FROM bookings WHERE id = ?', args: [bookingId] })).rows[0]?.starts_at;
    const said: CallState['said'] = (startsAt && (await liveCallOf(db, bookingId))?.said) || {};
    const earlier = (await lastCallFor(db, bookingId))?.numbers ?? [];
    return NUMBER_KEYS.flatMap((key) => {
      const here = said[key];
      const before = earlier.find((n) => n.key === key);
      if (here) return [{ key, before: here.value, beforeAt: dayOf(String(startsAt)), after: null, afterAt: null }];
      return before ? [{ key, before: before.value, beforeAt: dayOf(before.on), after: null, afterAt: null }] : [];
    });
  }

  async function read(bookingId: string): Promise<DealResults> {
    const r = (await db.execute({ sql: 'SELECT * FROM deal_results WHERE booking_id = ?', args: [bookingId] })).rows[0];
    if (!r) return { numbers: await fromCalls(bookingId), business: '', did: '', agreedOn: null };
    return { numbers: JSON.parse(String(r.numbers)) as ResultNumber[], business: String(r.business), did: String(r.did), agreedOn: (r.agreed_on as string | null) ?? null };
  }

  return {
    read,

    /** Keeps the call's numbers when a deal is won, so they outlive the call. A deal already kept stays as it is. */
    async keep(bookingId: string): Promise<void> {
      const at = now().toISOString();
      await db.execute({
        sql: "INSERT INTO deal_results (booking_id, numbers, business, did, won_at, updated_at) SELECT ?, ?, '', '', ?, ? WHERE EXISTS (SELECT 1 FROM deals WHERE booking_id = ? AND stage = 'won') ON CONFLICT (booking_id) DO NOTHING",
        args: [bookingId, JSON.stringify(await fromCalls(bookingId)), at, at, bookingId],
      });
    },

    /**
     * Saves a won deal's results. With the client's permission the best one
     * joins Past Work, in place of what this deal shared before; without it,
     * whatever this deal shared is taken out. Returns why it was not saved, or null.
     */
    async save(bookingId: string, results: DealResults): Promise<string | null> {
      const deal = (
        await db.execute({
          sql: "SELECT d.updated_at, json_extract(r.content, '$.industry') AS industry FROM deals d LEFT JOIN reports r ON r.booking_id = d.booking_id WHERE d.booking_id = ? AND d.stage = 'won'",
          args: [bookingId],
        })
      ).rows[0];
      if (!deal) return 'Only a won deal keeps results.';
      const store = pastWorkStore(db, now);
      const work = (await store.list()).filter((w) => w.from !== bookingId);
      const best = results.agreedOn ? bestResult(results.numbers) : null;
      if (best) {
        const playbook = matchPlaybook(deal.industry as string | null, PLAYBOOK_TEMPLATES)?.id;
        if (!playbook) return 'The report names no industry, so this result cannot be shown to similar businesses.';
        const shared: PastWork = { playbook, business: results.business, did: results.did, result: resultSentence(best), url: null, from: bookingId };
        work.unshift(shared);
        const checked = pastWorkInput.safeParse({ work });
        if (!checked.success) return checked.error.issues[0]!.message;
      }
      const at = now().toISOString();
      await db.execute({
        sql: `INSERT INTO deal_results (booking_id, numbers, business, did, agreed_on, won_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)
              ON CONFLICT (booking_id) DO UPDATE SET numbers = excluded.numbers, business = excluded.business, did = excluded.did, agreed_on = excluded.agreed_on, updated_at = excluded.updated_at`,
        args: [bookingId, JSON.stringify(results.numbers), results.business, results.did, results.agreedOn, String(deal.updated_at), at],
      });
      await store.save(work);
      return null;
    },
  };
}
