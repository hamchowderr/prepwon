import { createHash, randomBytes, randomUUID } from 'node:crypto';

import type { ControlDb } from '@prepwon/db';
import { meetingPlatform, type RecallClient, sameMeeting } from '@prepwon/meetings';

import type { UsageMeter } from '../usage/caps.ts';

export interface BotDeps {
  control: ControlDb;
  /** Null when no Recall key is set. */
  recall: Pick<RecallClient, 'createBot' | 'deleteBot'> | null;
  /** The server's public URL, for the bot's transcript webhook. */
  publicUrl: string;
  /** Monthly caps: no new bot past the company's notetaker minutes. */
  usage?: Pick<UsageMeter, 'check'>;
  now?: () => Date;
}

export type CallStatus = 'pending' | 'scheduled' | 'no_bot' | 'failed';
/** Why a call has no bot when its rep chose another way to record it. */
export const CHOICE_NOTE = {
  computer: 'This call is recorded on a computer, so no bot joins.',
  none: 'This call is set to not be recorded.',
} as const;
export type BotResult = { callId: string; status: CallStatus; note: string | null };

/** The bot joins two minutes early, or now when the call starts sooner. */
export function botJoinAt(startAt: Date, now: Date): Date {
  const early = new Date(startAt.getTime() - 2 * 60_000);
  return early > now ? early : now;
}

const sha256 = (v: string) => createHash('sha256').update(v).digest('hex');

/** Gives a booking its one meeting bot. */
export function bookingBot(deps: BotDeps) {
  const now = deps.now ?? (() => new Date());

  /** Sends the bot for a call row this caller has claimed ('pending'), and records what happened on it. */
  async function send(orgId: string, bookingId: string, callId: string): Promise<BotResult> {
    const db = await deps.control.openOrgDb(orgId);
    const choice = async () => (await db.execute({ sql: 'SELECT record_by FROM bookings WHERE id = ?', args: [bookingId] })).rows[0]?.record_by as keyof typeof CHOICE_NOTE | null;
    const record = async (status: CallStatus, fields: { botId?: string; joinAt?: string; hookSecret?: string; note?: string } = {}): Promise<BotResult> => {
      await db.execute({
        sql: 'UPDATE calls SET status = ?, bot_id = ?, join_at = ?, hook_secret = ?, note = ? WHERE id = ?',
        args: [status, fields.botId ?? null, fields.joinAt ?? null, fields.hookSecret ?? null, fields.note ?? null, callId],
      });
      // The rep may have turned the bot off while it was being sent. Read after the write: a choice made later finds the bot on the row.
      const chosen = status === 'scheduled' ? await choice() : null;
      if (chosen) {
        if (fields.hookSecret && fields.botId) await deps.recall?.deleteBot(fields.botId);
        return record('no_bot', { note: CHOICE_NOTE[chosen] });
      }
      return { callId, status, note: fields.note ?? null };
    };

    // Read here, not passed in: the booking may have moved or been cancelled while its report was researched.
    const booking = (await db.execute({ sql: 'SELECT meeting_url, starts_at, cancelled_at, hidden FROM bookings WHERE id = ?', args: [bookingId] })).rows[0];
    if (!booking || booking.cancelled_at != null) return record('no_bot', { note: 'The meeting was cancelled.' });
    if (booking.hidden != null) return record('no_bot', { note: 'The call was removed.' });
    const chosen = await choice();
    if (chosen) return record('no_bot', { note: CHOICE_NOTE[chosen] });
    if (!deps.recall) return record('no_bot', { note: 'Meeting bots are not set up on this server.' });
    const meetingUrl = String(booking.meeting_url ?? '');
    if (!meetingUrl) return record('no_bot', { note: 'This call has no meeting link (a phone or in-person call), so no bot joins.' });
    if (!meetingPlatform(meetingUrl)) return record('no_bot', { note: 'The meeting link is not a Zoom, Google Meet or Teams link.' });

    // The rep's calendar may have given this meeting a bot already: share it, never send two.
    const startsAt = new Date(String(booking.starts_at));
    const at = startsAt.getTime();
    const { rows: calendarBots } = await db.execute({
      sql: "SELECT bot_id, meeting_url, starts_at FROM calendar_bots WHERE status = 'scheduled' AND starts_at BETWEEN ? AND ?",
      args: [new Date(at - 120_000).toISOString(), new Date(at + 120_000).toISOString()],
    });
    const shared = calendarBots.find((r) => sameMeeting({ url: String(r.meeting_url), at: Date.parse(String(r.starts_at)) }, { url: meetingUrl, at }));
    if (shared) {
      return record('scheduled', { botId: String(shared.bot_id), joinAt: startsAt.toISOString(), note: "The rep's calendar already gave this meeting a bot." });
    }

    const secret = randomBytes(24).toString('base64url');
    const joinAt = botJoinAt(startsAt, now());
    try {
      const cap = await deps.usage?.check(orgId, 'bot_minutes');
      if (cap) return await record('no_bot', { note: cap.message });
      const org = await deps.control.getOrg(orgId);
      const bot = await deps.recall.createBot({
        meetingUrl,
        botName: `${org?.name ?? 'Prepwon'} Notetaker`,
        joinAt,
        transcriptWebhookUrl: `${deps.publicUrl}/orgs/${orgId}/calls/${callId}/transcript?token=${secret}`,
        metadata: { org: orgId, call: callId, booking: bookingId },
      });
      return await record('scheduled', { botId: bot.id, joinAt: joinAt.toISOString(), hookSecret: sha256(secret) });
    } catch (error) {
      console.warn(`[BOOKING] bot failed for ${bookingId}: ${error instanceof Error ? error.message : String(error)}`);
      return record('failed', { note: 'The meeting bot could not be scheduled.' });
    }
  }

  async function current(orgId: string, bookingId: string): Promise<BotResult> {
    const db = await deps.control.openOrgDb(orgId);
    const r = (await db.execute({ sql: 'SELECT id, status, note FROM calls WHERE booking_id = ?', args: [bookingId] })).rows[0]!;
    return { callId: String(r.id), status: r.status as CallStatus, note: r.note == null ? null : String(r.note) };
  }

  return {
    /**
     * The booking's first bot. The call row is claimed before Recall is called: a
     * re-run, or a second run at the same time, finds the row taken and books no
     * second bot. A row left 'pending' by a crash is never retried, because the
     * bot may exist.
     */
    async first(orgId: string, bookingId: string): Promise<BotResult> {
      const db = await deps.control.openOrgDb(orgId);
      const { rows } = await db.execute({
        sql: `INSERT INTO calls (id, booking_id, status, created_at) VALUES (?, ?, 'pending', ?)
              ON CONFLICT (booking_id) DO NOTHING RETURNING id`,
        args: [randomUUID(), bookingId, now().toISOString()],
      });
      return rows[0] ? send(orgId, bookingId, String(rows[0].id)) : current(orgId, bookingId);
    },

    /** Tries again for a call that ended up with no bot; a call that has one, or is getting one, is left as it is. */
    async retry(orgId: string, bookingId: string): Promise<BotResult> {
      const db = await deps.control.openOrgDb(orgId);
      const { rows } = await db.execute({
        sql: "UPDATE calls SET status = 'pending' WHERE booking_id = ? AND status IN ('no_bot', 'failed') RETURNING id",
        args: [bookingId],
      });
      return rows[0] ? send(orgId, bookingId, String(rows[0].id)) : this.first(orgId, bookingId);
    },
  };
}
