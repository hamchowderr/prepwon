import type { Crm } from '@prepwon/crm';
import type { ControlDb } from '@prepwon/db';
import type { RecallClient } from '@prepwon/meetings';

import { DESKTOP_EVENTS, desktopEvents } from '../desktop/events.ts';
import type { Notify } from '../notices/store.ts';
import type { UsageMeter } from '../usage/caps.ts';
import { nobodyElseJoined, noNotesText } from './missed.ts';
import { notesLink } from './workflow.ts';

/** The Recall events the call path reads: the bot getting in, a computer recording going up, then the recording and its transcript. */
export const BOT_JOIN_EVENTS = ['bot.in_waiting_room', 'bot.in_call_recording'] as const;
export const AFTER_CALL_EVENTS = [...BOT_JOIN_EVENTS, 'recording.done', 'transcript.done', 'transcript.failed', ...DESKTOP_EVENTS] as const;
export type AfterCallEvent = (typeof AFTER_CALL_EVENTS)[number];

/** A Recall recording or transcript webhook body (artifact status change). */
export interface RecallArtifactEvent {
  event?: string;
  data?: {
    data?: { code?: string; sub_code?: string | null; updated_at?: string };
    bot?: { id?: string; metadata?: Record<string, string> | null };
    sdk_upload?: { id?: string; metadata?: Record<string, string> | null };
    recording?: { id?: string };
    transcript?: { id?: string; metadata?: Record<string, string> | null };
  };
}

export const isAfterCallEvent = (type: string | undefined): type is AfterCallEvent => (AFTER_CALL_EVENTS as readonly string[]).includes(type ?? '');

export interface AfterCallEventDeps {
  control: ControlDb;
  recall: RecallClient;
  notify: Notify;
  /** Starts the after-call workflow for a call whose transcript is done. */
  start: (orgId: string, callId: string) => Promise<unknown>;
  /** Counts each bot's minutes in the call against the company's monthly notetaker minutes. */
  usage?: Pick<UsageMeter, 'add'>;
  /** The company's CRM, to take a call's note out of when its recording moves to another call. */
  crmFor?: (orgId: string) => Promise<Crm | null>;
  now?: () => Date;
}

/** The call a bot belongs to: a booking's bot first (a booking can share a calendar bot), then a calendar bot. */
async function callOf(control: ControlDb, orgId: string, botId: string) {
  const db = await control.openOrgDb(orgId);
  const call = (await db.execute({ sql: 'SELECT id, booking_id FROM calls WHERE bot_id = ?', args: [botId] })).rows[0];
  if (call) return { db, id: String(call.id), source: 'booking' as const, bookingId: String(call.booking_id), userId: null };
  const bot = (
    await db.execute({
      sql: 'SELECT b.id, b.booking_id, c.user_id FROM calendar_bots b LEFT JOIN calendars c ON c.id = b.calendar_id WHERE b.bot_id = ?',
      args: [botId],
    })
  ).rows[0];
  if (!bot) return null;
  return { db, id: String(bot.id), source: 'calendar' as const, bookingId: (bot.booking_id as string | null) ?? null, userId: (bot.user_id as string | null) ?? null };
}

/**
 * Recall's recording and transcript events for Prepwon's bots. The bot's
 * metadata names the org (`org`). recording.done asks Recall for a full
 * transcript of the recording; that transcript's transcript.done starts the
 * after-call workflow once; transcript.failed marks the call and tells the rep.
 * The live transcript's own transcript.done is ignored once a full one is asked for.
 * Calls recorded on a rep's computer go to `desktopEvents`, and end in the same workflow.
 */
export function afterCallEvents(deps: AfterCallEventDeps) {
  const now = deps.now ?? (() => new Date());
  const desktop = desktopEvents(deps);

  return {
    /** How a computer recording that is over is doing. */
    checkRecording: desktop.check,
    /** Moves a call's computer recording to the call it really is. */
    moveRecording: desktop.move,

    async handle(ev: RecallArtifactEvent): Promise<void> {
      const type = ev.event;
      if (await desktop.handle(ev)) return;
      const botId = ev.data?.bot?.id;
      const orgId = ev.data?.bot?.metadata?.org;
      if (!isAfterCallEvent(type) || !botId || !orgId || !(await deps.control.getOrg(orgId))) return;
      const call = await callOf(deps.control, orgId, botId);
      if (!call) return;
      const { db } = call;
      const at = now().toISOString();

      // When the event happened at Recall; a late delivery still counts the right minutes.
      const happened = ev.data?.data?.updated_at ?? at;
      if (type === 'bot.in_call_recording') {
        await db.execute({ sql: 'INSERT INTO bot_sessions (bot_id, started_at) VALUES (?, ?) ON CONFLICT (bot_id) DO NOTHING', args: [botId, happened] });
      }
      if (type === 'recording.done') {
        // Once per bot: the minutes from the start of recording to its end.
        const { rows } = await db.execute({
          sql: `UPDATE bot_sessions SET minutes = max(0, (julianday(?) - julianday(started_at)) * 1440)
                WHERE bot_id = ? AND minutes IS NULL AND started_at IS NOT NULL RETURNING minutes`,
          args: [happened, botId],
        });
        if (rows[0]) await deps.usage?.add(orgId, 'bot_minutes', Number(rows[0].minutes));
      }

      if (type === 'bot.in_waiting_room' || type === 'bot.in_call_recording') {
        // Once per call: the waiting room and the start of recording both count.
        const link = `/app/live/${call.id}`;
        if ((await db.execute({ sql: "SELECT 1 FROM notices WHERE kind = 'bot_joined' AND link = ?", args: [link] })).rows[0]) return;
        const text = type === 'bot.in_waiting_room' ? 'Your notetaker is in the waiting room. Admit it to start the live screen.' : 'Your notetaker is in the call. Open the live screen.';
        await deps.notify(orgId, { userId: call.userId, kind: 'bot_joined', text, link });
        return;
      }

      await db.execute({
        sql: `INSERT INTO call_notes (id, source, booking_id, user_id, bot_id, status, created_at, updated_at)
              VALUES (?, ?, ?, ?, ?, 'transcribing', ?, ?) ON CONFLICT (id) DO NOTHING`,
        args: [call.id, call.source, call.bookingId, call.userId, botId, at, at],
      });
      const row = (await db.execute({ sql: 'SELECT status, transcript_id, missed FROM call_notes WHERE id = ?', args: [call.id] })).rows[0]!;
      const ours = (row.transcript_id as string | null) ?? null;

      if (type === 'recording.done') {
        const recordingId = ev.data?.recording?.id;
        // Once per recording: Recall retries a webhook until it gets a 2xx.
        if (!recordingId || ours) return;
        await db.execute({ sql: 'UPDATE call_notes SET recording_id = ?, updated_at = ? WHERE id = ?', args: [recordingId, at, call.id] });
        if (call.bookingId && (await nobodyElseJoined(deps, orgId, call.bookingId, recordingId)))
          await db.execute({ sql: 'UPDATE call_notes SET missed = 1 WHERE id = ?', args: [call.id] });
        const t = await deps.recall.createTranscript(recordingId);
        await db.execute({ sql: 'UPDATE call_notes SET transcript_id = ?, updated_at = ? WHERE id = ? AND transcript_id IS NULL', args: [t.id, now().toISOString(), call.id] });
        return;
      }

      const transcriptId = ev.data?.transcript?.id;
      if (!transcriptId || (ours && ours !== transcriptId)) return;

      if (type === 'transcript.failed') {
        if (row.status === 'ready') return;
        const reason = ev.data?.data?.sub_code ?? 'failed';
        await db.execute({
          sql: "UPDATE call_notes SET status = 'failed', transcript_id = ?, error = ?, updated_at = ? WHERE id = ?",
          args: [transcriptId, `Recall could not transcribe the recording (${reason}).`, at, call.id],
        });
        await deps.notify(orgId, { userId: call.userId, kind: 'notes_failed', text: noNotesText(row.missed, 'The recording of your call could not be transcribed, so it has no notes.'), link: notesLink(call.bookingId) });
        return;
      }

      // transcript.done: claim the call so a repeat delivery starts nothing.
      const claimed = await db.execute({
        sql: "UPDATE call_notes SET status = 'writing', transcript_id = ?, updated_at = ? WHERE id = ? AND status = 'transcribing' RETURNING id",
        args: [transcriptId, at, call.id],
      });
      if (claimed.rows[0]) await deps.start(orgId, call.id);
    },
  };
}

export type AfterCallEvents = ReturnType<typeof afterCallEvents>;
