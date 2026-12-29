import { type CallState, matchIndustry, type Report, saidSteps, unitOf } from '@prepwon/domain';
import { z } from 'zod';

import type { AfterCallEventDeps } from '../aftercall/events.ts';
import { nobodyElseJoined } from '../aftercall/missed.ts';
import { notesLink, type SavedCrmNote } from '../aftercall/workflow.ts';
import { SAME_CALL_MS } from './parts.ts';
import { type DesktopRecording, isGoing, type desktopRecordings } from './recordings.ts';
import { recordedCall } from './start.ts';

export const moveRecordingInput = z.strictObject({ to: z.string().min(1).max(128) });

export type MoveResult =
  /** `left`: what could not follow the recording, for the rep to see to. */
  { ok: true; left: string[] } | { ok: false; error: 'not_found' | 'refused'; message?: string };

export interface MoveDeps extends AfterCallEventDeps {
  recordings: ReturnType<typeof desktopRecordings>;
  /** Runs work on a call after the work already under way on it. */
  inTurn: (callId: string, run: () => Promise<void>) => Promise<void>;
}

const refuse = (message: string): MoveResult => ({ ok: false, error: 'refused', message });
const parse = <T>(v: unknown): T | null => (typeof v === 'string' ? (JSON.parse(v) as T) : null);
const later = <T extends { at: number }>(x: T | null | undefined) => (x && x.at > 0 ? x : null);
const said = <T extends object>(x: T | undefined) => Object.fromEntries(Object.entries(x ?? {}).filter(([, v]) => later(v as { at: number }))) as T;

/** What the live call heard, for another prospect: all that came from the first one's report or earlier calls is left out. */
export function heardBy(s: CallState, prospect: string | null, report: Report | null): CallState {
  const industry = matchIndustry(report?.industry ?? null);
  return {
    ...s,
    prospect,
    unit: industry && unitOf(industry),
    // What was known before the call began is saved at 0.
    said: said(s.said),
    funnel: said(s.funnel),
    decider: later(s.decider),
    tried: later(s.tried),
    afterYes: saidSteps(s.afterYes ?? [], s.transcript.filter((l) => !l.rep).map((l) => l.text)),
    opening: [],
    recap: [],
    confirmed: [],
    likely: [],
    better: null,
  };
}

const RESET = `status = 'writing', transcript = NULL, lines = NULL, notes = NULL, follow_up = NULL, follow_up_at = NULL, review = NULL, review_status = NULL,
  error = NULL, recording_deleted_at = NULL, crm = NULL, crm_note = NULL`;

/**
 * Moves what a rep recorded on their computer from one call to another: the
 * recording, its transcript and what the live call heard. Both calls' notes are
 * then written again, the second with the right prospect's report. A meeting
 * bot's own recording stays, because it was in that call's meeting. The first
 * call's CRM note and untouched follow-up draft are taken away; what the rep
 * wrote or already shared is not, and `left` says so.
 */
export async function moveRecording(deps: MoveDeps, orgId: string, by: { userId: string; owner: boolean }, from: string, to: string): Promise<MoveResult> {
  const { control, recordings, inTurn, notify } = deps;
  const now = deps.now ?? (() => new Date());
  const db = await control.openOrgDb(orgId);
  const one = async (sql: string, ...args: (string | null)[]) => (await db.execute({ sql, args })).rows[0];

  const started = (r: DesktopRecording) => Date.parse(r.startedAt!);
  const all = (await recordings.ofBooking(orgId, from)).filter((r) => r.startedAt);
  const newest = Math.max(...all.map(started));
  const moving = all.filter((r) => newest - started(r) < SAME_CALL_MS);
  if (!moving.length || !(by.owner || moving.every((r) => r.userId === by.userId))) return { ok: false, error: 'not_found' };
  if (from === to || !(await one('SELECT id FROM bookings WHERE id = ?', to))) return { ok: false, error: 'not_found' };

  const callOf = (bookingId: string) => recordedCall(control, orgId, { id: '', bookingId }, now);
  const [fromCall, toCall] = [await callOf(from), await callOf(to)];
  const ids = moving.map((r) => r.id);

  /** Why it cannot move now, or null. */
  async function blocked(): Promise<string | null> {
    if ((await recordings.ofBooking(orgId, from)).some(isGoing)) return 'This recording is still being saved. Try again when its notes are ready.';
    const { rows } = await db.execute({ sql: 'SELECT id, booking_id, status, typed, transcript, recording_id, recording_deleted_at FROM call_notes WHERE booking_id IN (?, ?)', args: [from, to] });
    const here = rows.find((r) => r.id === fromCall);
    if (rows.some((r) => r.status === 'transcribing' || r.status === 'writing') || (await recordings.ofBooking(orgId, to)).some(isGoing)) return 'Notes are being written right now. Try again when they are ready.';
    if (!moving.some((r) => r.status === 'noted' || r.status === 'transcribed')) return 'This recording has no words, so there is nothing to move.';
    if (here?.typed != null) return 'You wrote these notes yourself, so they stay with this call.';
    if (here?.recording_deleted_at != null) return 'This recording was deleted, so it can not move.';
    // Its own notes are of another meeting, or of words the rep gave.
    const own = rows.filter((r) => r.booking_id === to && (r.typed != null || r.status === 'ready'));
    const recorded = (await recordings.ofBooking(orgId, to)).filter((r) => r.startedAt);
    const bot = await one("SELECT s.started_at FROM call_notes n JOIN bot_sessions s ON s.bot_id = n.bot_id WHERE n.id = ? AND n.bot_id <> '' AND n.transcript_id IS NOT NULL", toCall);
    const times = [...recorded.map(started), ...(bot?.started_at ? [Date.parse(String(bot.started_at))] : [])];
    if (own.some((r) => r.typed != null || r.recording_id == null) || (own.length && !times.some((t) => Math.abs(t - newest) < SAME_CALL_MS))) return 'That call already has its own notes. Pick another call.';
    return null;
  }

  // Asked here too: waiting for a turn would wait for the notes being written.
  const early = await blocked();
  if (early) return refuse(early);

  const left: string[] = [];
  const names = async (bookingId: string) => {
    const b = await one("SELECT json_extract(payload, '$.prospectName') AS name, prospect_email FROM bookings WHERE id = ?", bookingId);
    return String(b?.name ?? b?.prospect_email ?? 'the first call');
  };
  let result: MoveResult = { ok: true, left };
  let again = false;

  const move = async () => {
    const why = await blocked();
    if (why) return void (result = refuse(why));
    const [source, target] = [await one('SELECT * FROM call_notes WHERE id = ?', fromCall), await one('SELECT crm, crm_note FROM call_notes WHERE id = ?', toCall)];
    // A bot's transcript, or an earlier meeting's recordings, still give the first call notes.
    const stays = (await recordings.ofBooking(orgId, from)).filter((r) => !ids.includes(r.id) && r.status === 'noted');
    again = source?.transcript_id != null || stays.length > 0;
    const page = await one('SELECT status, updated_at FROM follow_ups WHERE booking_id = ?', from);
    const untouched = page?.status === 'draft' && page.updated_at === source?.follow_up_at;
    const live = parse<CallState>((await one('SELECT state FROM live_calls WHERE id = ?', fromCall))?.state);
    const report = parse<Report>((await one('SELECT content FROM reports WHERE booking_id = ?', to))?.content);
    const alone = (await Promise.all(moving.map((r) => r.source ? false : r.recordingId ? nobodyElseJoined(deps, orgId, to, r.recordingId) : true))).every(Boolean);
    const recordingId = moving.find((r) => r.recordingId)?.recordingId ?? null;
    const at = now().toISOString();

    await db.batch(
      [
        { sql: "UPDATE desktop_recordings SET booking_id = ?, status = CASE status WHEN 'transcribed' THEN 'noted' ELSE status END WHERE id IN (SELECT value FROM json_each(?))", args: [to, JSON.stringify(ids)] },
        again
          ? {
              sql: `UPDATE call_notes SET ${RESET}, missed = NULL, recording_id = CASE WHEN transcript_id IS NULL OR recording_id IN (SELECT value FROM json_each(?)) THEN ? ELSE recording_id END, updated_at = ? WHERE id = ?`,
              args: [JSON.stringify(moving.map((r) => r.recordingId)), stays[0]?.recordingId ?? null, at, fromCall],
            }
          : { sql: 'DELETE FROM call_notes WHERE id = ?', args: [fromCall] },
        {
          sql: `INSERT INTO call_notes (id, source, booking_id, user_id, bot_id, recording_id, status, missed, created_at, updated_at) VALUES (?, 'booking', ?, ?, '', ?, 'writing', ?, ?, ?)
                ON CONFLICT (id) DO UPDATE SET ${RESET}, recording_id = CASE WHEN transcript_id IS NULL THEN excluded.recording_id ELSE recording_id END,
                  missed = CASE WHEN missed = 0 THEN 0 ELSE excluded.missed END, updated_at = excluded.updated_at`,
          args: [toCall, to, moving[0]!.userId, recordingId, alone ? 1 : 0, String(source?.created_at ?? at), at],
        },
        // Heard together with a bot's own call, it can not be told apart, so neither call keeps it.
        ...(live && !again
          ? [{ sql: "INSERT INTO live_calls (id, source, state, created_at, updated_at) VALUES (?, 'booking', ?, ?, ?) ON CONFLICT (id) DO NOTHING", args: [toCall, JSON.stringify(heardBy(live, await names(to), report)), at, at] }]
          : []),
        { sql: 'DELETE FROM live_calls WHERE id = ?', args: [fromCall] },
        { sql: 'DELETE FROM later_emails WHERE booking_id = ? AND created_at > ?', args: [from, moving[0]!.startedAt!] },
        ...(untouched ? [{ sql: "DELETE FROM follow_ups WHERE booking_id = ? AND status = 'draft'", args: [from] }] : []),
      ],
      'write',
    );

    const who = await names(from);
    if (page?.status === 'published') left.push(`The follow-up page for ${who} was already shared, so it has not changed.`);
    else if (page && !untouched) left.push(`The follow-up page for ${who} may use words from this recording. Check it before you share it.`);
    for (const [row, name] of [[source, who], [target, await names(to)]] as const) {
      if (row?.crm === 'written' && !(await uncrm(parse<SavedCrmNote>(row.crm_note)))) left.push(`The old note about this call is still on ${name} in your CRM. Remove it there.`);
    }
  };

  /** Takes a note out of the CRM. False when it is still there. */
  async function uncrm(note: SavedCrmNote | null): Promise<boolean> {
    try {
      const crm = note && (await deps.crmFor?.(orgId));
      if (!crm || crm.name !== note.crm) return false;
      await crm.removeNote(note.contactId, note.noteId);
      return true;
    } catch (error) {
      console.warn(`[DESKTOP] CRM note not removed for ${fromCall}: ${error instanceof Error ? error.message : String(error)}`);
      return false;
    }
  }

  // Always in the same order, so two moves the other way round do not wait for each other.
  const [first, second] = [fromCall, toCall].sort() as [string, string];
  await inTurn(first, () => inTurn(second, move));
  if (!(result as MoveResult).ok) return result;

  // The page closes; the rep's list keeps what is left to do.
  for (const text of left) await notify(orgId, { userId: moving[0]!.userId, kind: 'recording_moved', text, link: notesLink(from) });
  // The notes take a while, so the answer does not wait for them. A run that fails marks its call and tells the rep.
  for (const callId of again ? [toCall, fromCall] : [toCall]) {
    void inTurn(callId, async () => void (await deps.start(orgId, callId))).catch((error: unknown) => {
      console.error(`[DESKTOP] notes not written for ${callId}: ${error instanceof Error ? error.message : String(error)}`);
    });
  }
  return result;
}
