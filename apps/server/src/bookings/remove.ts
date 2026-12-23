import type { Client } from '@libsql/client';

import type { CalendarService } from '../calendar/service.ts';

export interface RemoveDeps {
  db: Client;
  orgId: string;
  /** Without it, only the booking's own bot is removed. */
  calendars?: Pick<CalendarService, 'get' | 'markSales'>;
  /** Moves or removes a booking's own bot. */
  changed?: (bookingId: string, change: 'moved' | 'cancelled') => void;
  now?: () => Date;
}

/** Why a rep takes a call off their lists: just this one, or because it is no sales call, nor are later ones with that guest. */
export type RemoveReason = 'removed' | 'not_sales';

/**
 * Takes calls off the lists, and puts them back. Nothing is deleted: the booking,
 * its report and its notes stay. A call still coming up also loses its bot, and
 * its calendar meeting is marked as no sales call, so the next sync leaves it off.
 */
export function bookingRemoval({ db, orgId, calendars, changed, now = () => new Date() }: RemoveDeps) {
  async function read(ids: string[]) {
    const { rows } = await db.execute({ sql: 'SELECT id, starts_at, cancelled_at, hidden FROM bookings WHERE id IN (SELECT value FROM json_each(?))', args: [JSON.stringify(ids)] });
    if (rows.length !== new Set(ids).size) return null;
    return rows.map((r) => ({
      id: String(r.id),
      comingUp: r.starts_at != null && Date.parse(String(r.starts_at)) > now().getTime(),
      cancelled: r.cancelled_at != null,
      hidden: r.hidden != null,
    }));
  }

  const hide = (id: string, why: RemoveReason | null) => db.execute({ sql: 'UPDATE bookings SET hidden = ? WHERE id = ?', args: [why, id] });

  /** Marks the booking's calendar meetings; false when it is on no calendar, or its meetings are gone. */
  async function mark(id: string, sales: boolean, options: { remember?: boolean; onlyRuledOut?: boolean } = {}): Promise<boolean> {
    if (!calendars) return false;
    const { rows } = await db.execute({
      sql: `SELECT k.event_id, k.calendar_id FROM calendar_bots k
            LEFT JOIN calendar_marks m ON m.calendar_id = k.calendar_id AND m.event_id = k.event_id
            WHERE k.booking_id = ? AND (? OR m.sales = 0)`,
      args: [id, !options.onlyRuledOut],
    });
    let marked = false;
    for (const r of rows) {
      const calendar = await calendars.get(orgId, String(r.calendar_id));
      if (calendar && (await calendars.markSales(orgId, calendar, String(r.event_id), sales, { remember: options.remember }))) marked = true;
    }
    return marked;
  }

  return {
    /** False when any of the bookings is not this org's; then none is removed. */
    async remove(ids: string[], why: RemoveReason): Promise<boolean> {
      const found = await read(ids);
      if (!found) return false;
      for (const b of found) {
        if (b.hidden) continue;
        // Hidden first, so the sync the mark starts keeps the rep's reason.
        await hide(b.id, why);
        if (b.cancelled || !b.comingUp) continue;
        try {
          if (!(await mark(b.id, false, { remember: why === 'not_sales' }))) changed?.(b.id, 'cancelled');
        } catch (error) {
          await hide(b.id, null);
          throw error;
        }
      }
      return true;
    },

    /** Undoes `remove`: a call still coming up gets its bot back. */
    async restore(ids: string[]): Promise<boolean> {
      const found = await read(ids);
      if (!found) return false;
      for (const b of found) {
        if (!b.hidden) continue;
        // Shown after the mark: the sync brings back only a booking that is hidden.
        const marked = b.comingUp && (await mark(b.id, true, { onlyRuledOut: true }));
        await hide(b.id, null);
        if (b.comingUp && !b.cancelled && !marked) changed?.(b.id, 'moved');
      }
      return true;
    },
  };
}
