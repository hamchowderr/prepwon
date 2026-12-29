import type { ControlDb } from '@prepwon/db';
import type { RecallClient } from '@prepwon/meetings';
import { z } from 'zod';

import type { CalendarService } from '../calendar/service.ts';
import { type BotDeps, type BotResult, bookingBot, CHOICE_NOTE } from './bot.ts';

/** How a call is recorded: by the meeting bot, on the rep's computer, or not at all. */
export const recordByInput = z.strictObject({ by: z.enum(['bot', 'computer', 'none']) });
export type RecordBy = z.infer<typeof recordByInput>['by'];

export interface RecordByDeps extends Omit<BotDeps, 'recall'> {
  control: ControlDb;
  recall: Pick<RecallClient, 'createBot' | 'deleteBot'> | null;
  /** Without it, only the booking's own bot is changed. */
  calendars?: Pick<CalendarService, 'get' | 'sync'>;
}

/**
 * Sets how a call is recorded. Another way than the bot takes its bot away, from
 * Recall and from every calendar the meeting is on; the bot again brings one back.
 * Throws, with the call left as it was, when the bot could not be taken away.
 */
export function bookingRecordBy(deps: RecordByDeps) {
  return async function recordBy(orgId: string, bookingId: string, by: RecordBy): Promise<BotResult | null> {
    const db = await deps.control.openOrgDb(orgId);
    const before = (await db.execute({ sql: 'SELECT record_by FROM bookings WHERE id = ?', args: [bookingId] })).rows[0];
    if (!before) return null;
    const save = (value: string | null) => db.execute({ sql: 'UPDATE bookings SET record_by = ? WHERE id = ?', args: [value, bookingId] });

    /** Every calendar with a meeting at this call's time: each reads the choice as it syncs. */
    async function syncCalendars() {
      if (!deps.calendars) return;
      const { rows } = await db.execute({
        sql: `SELECT DISTINCT k.calendar_id FROM calendar_bots k JOIN bookings b ON b.id = ?
              WHERE k.booking_id = b.id OR abs(julianday(k.starts_at) - julianday(b.starts_at)) * 1440 <= 2`,
        args: [bookingId],
      });
      for (const r of rows) {
        const id = String(r.calendar_id);
        if (await deps.calendars.get(orgId, id)) await deps.calendars.sync(orgId, id);
      }
    }

    // Saved first, so a sync or a report running now sends no bot after this one is taken away.
    await save(by === 'bot' ? null : by);
    if (by === 'bot') {
      // The calendar's bot first: the call then shares it instead of getting a second one.
      if (before.record_by != null) await syncCalendars();
      return bookingBot(deps).retry(orgId, bookingId);
    }
    try {
      await syncCalendars();
      const call = (
        await db.execute({
          sql: 'SELECT id, bot_id, EXISTS (SELECT 1 FROM calendar_bots k WHERE k.bot_id = calls.bot_id) AS shared FROM calls WHERE booking_id = ?',
          args: [bookingId],
        })
      ).rows[0];
      if (call?.bot_id != null && !call.shared) await deps.recall?.deleteBot(String(call.bot_id));
      const note = CHOICE_NOTE[by];
      if (call) await db.execute({ sql: "UPDATE calls SET status = 'no_bot', bot_id = NULL, join_at = NULL, hook_secret = NULL, note = ? WHERE id = ?", args: [note, String(call.id)] });
      // With no call row yet, the report's workflow reads the choice when it makes one.
      return { callId: call ? String(call.id) : '', status: 'no_bot', note };
    } catch (error) {
      await save(before.record_by == null ? null : String(before.record_by));
      // Gives a bot back to a calendar that had already lost it.
      await syncCalendars().catch(() => {});
      throw error;
    }
  };
}
