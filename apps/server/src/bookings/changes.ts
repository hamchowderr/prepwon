import { createHash, randomBytes } from 'node:crypto';

import type { ControlDb } from '@prepwon/db';
import type { RecallClient } from '@prepwon/meetings';

import type { UsageMeter } from '../usage/caps.ts';
import { bookingBot, botJoinAt } from './bot.ts';

export interface ChangeDeps {
  control: ControlDb;
  recall: Pick<RecallClient, 'createBot' | 'deleteBot'> | null;
  publicUrl: string;
  usage?: Pick<UsageMeter, 'check'>;
  now?: () => Date;
}

const sha256 = (v: string) => createHash('sha256').update(v).digest('hex');
const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error));

/**
 * Keeps a booking's own meeting bot in step when the booking moves or is
 * cancelled. A bot shared with the rep's calendar is left alone: Recall moves
 * or removes calendar bots with their event. A meeting that gains a link on the
 * calendar takes that event's bot; one that loses its link is left with none. A
 * booking whose workflow has not tried for a bot yet needs nothing: the workflow reads the booking's time
 * then, and skips a cancelled booking.
 */
export function bookingChanges(deps: ChangeDeps) {
  const now = deps.now ?? (() => new Date());

  return async function changed(orgId: string, bookingId: string, change: 'moved' | 'cancelled'): Promise<void> {
    const db = await deps.control.openOrgDb(orgId);
    const call = (await db.execute({ sql: 'SELECT id, status, bot_id FROM calls WHERE booking_id = ?', args: [bookingId] })).rows[0];
    if (call && change === 'moved') {
      const booking = (await db.execute({ sql: 'SELECT meeting_url, starts_at, record_by FROM bookings WHERE id = ?', args: [bookingId] })).rows[0];
      const bot = (await db.execute({ sql: "SELECT bot_id FROM calendar_bots WHERE booking_id = ? AND status = 'scheduled' AND bot_id IS NOT NULL", args: [bookingId] })).rows[0];
      if (bot && call.status === 'no_bot' && booking!.record_by == null) {
        await db.execute({
          sql: "UPDATE calls SET status = 'scheduled', bot_id = ?, join_at = ?, note = ? WHERE id = ?",
          args: [String(bot.bot_id), String(booking!.starts_at), "The rep's calendar already gave this meeting a bot.", String(call.id)],
        });
        return;
      }
      if (!bot && (call.status === 'scheduled' || call.status === 'no_bot') && !booking!.meeting_url) {
        await db.execute({
          sql: "UPDATE calls SET status = 'no_bot', bot_id = NULL, join_at = NULL, note = ? WHERE id = ?",
          args: ['This call has no meeting link (a phone or in-person call), so no bot joins.', String(call.id)],
        });
        return;
      }
    }
    if (!call || call.status !== 'scheduled' || call.bot_id == null) {
      if (call && change === 'cancelled' && call.status !== 'no_bot') {
        await db.execute({ sql: "UPDATE calls SET status = 'no_bot', note = ? WHERE id = ?", args: ['The meeting was cancelled.', String(call.id)] });
      }
      // It is back on, or has a new time or link: a call that had no bot can have one now.
      if (call && change === 'moved') await bookingBot({ ...deps, now }).retry(orgId, bookingId);
      return;
    }
    const callId = String(call.id);
    const botId = String(call.bot_id);
    // Shared with the rep's calendar: Recall moves or removes that bot with its event (its id can change when it does).
    const shared = (await db.execute({ sql: 'SELECT 1 FROM calendar_bots WHERE bot_id = ? OR booking_id = ?', args: [botId, bookingId] })).rows[0];
    const booking = (await db.execute({ sql: 'SELECT meeting_url, starts_at FROM bookings WHERE id = ?', args: [bookingId] })).rows[0]!;

    if (change === 'cancelled') {
      if (!shared && deps.recall) {
        try {
          await deps.recall.deleteBot(botId);
        } catch (error) {
          console.warn(`[BOOKING] bot ${botId} not removed for cancelled ${bookingId}: ${errorText(error)}`);
        }
      }
      await db.execute({ sql: "UPDATE calls SET status = 'no_bot', bot_id = NULL, join_at = NULL, note = ? WHERE id = ?", args: ['The meeting was cancelled.', callId] });
      return;
    }

    if (shared || !deps.recall) {
      await db.execute({ sql: 'UPDATE calls SET join_at = ? WHERE id = ?', args: [String(booking.starts_at), callId] });
      return;
    }
    // A scheduled bot cannot be told a new time: remove it and send one for the new time.
    try {
      await deps.recall.deleteBot(botId);
    } catch (error) {
      console.warn(`[BOOKING] old bot ${botId} not removed for moved ${bookingId}: ${errorText(error)}`);
    }
    const org = await deps.control.getOrg(orgId);
    const secret = randomBytes(24).toString('base64url');
    const joinAt = botJoinAt(new Date(String(booking.starts_at)), now());
    try {
      const bot = await deps.recall.createBot({
        meetingUrl: String(booking.meeting_url),
        botName: `${org?.name ?? 'Prepwon'} Notetaker`,
        joinAt,
        transcriptWebhookUrl: `${deps.publicUrl}/orgs/${orgId}/calls/${callId}/transcript?token=${secret}`,
        metadata: { org: orgId, call: callId, booking: bookingId },
      });
      await db.execute({
        sql: 'UPDATE calls SET bot_id = ?, join_at = ?, hook_secret = ?, note = NULL WHERE id = ?',
        args: [bot.id, joinAt.toISOString(), sha256(secret), callId],
      });
    } catch (error) {
      console.warn(`[BOOKING] bot not rescheduled for moved ${bookingId}: ${errorText(error)}`);
      await db.execute({ sql: "UPDATE calls SET status = 'failed', bot_id = NULL, note = ? WHERE id = ?", args: ['The meeting moved and the bot could not be rescheduled.', callId] });
    }
  };
}
