import type { ControlDb } from "@prepwon/db";
import { type DealStage, type FormAnswer, type Report, type ReportChanges, type ReportStep, RUN_STALLED_MS } from "@prepwon/domain";
import { callName, personName, type RecordBy, type RowBot } from "@/lib/call-name";
import { forward } from "./api";
import type { Viewer } from "./practice";

type Env = Record<string, string | undefined>;

type Client = Awaited<ReturnType<ControlDb["openOrgDb"]>>;

/**
 * The org's booked calls and their reports, read from the org's own database.
 * The server's booking workflow writes them: a booking, then its report while
 * research runs, then the meeting bot.
 */
export type ReportStatus = "researching" | "ready" | "incomplete";
export type BotStatus = "pending" | "scheduled" | "no_bot" | "failed";

export interface BookedCall {
  bookingId: string;
  prospect: { name: string; email: string; website: string };
  meetingUrl: string | null;
  startsAt: string | null;
  /** Set when the meeting was cancelled in the rep's calendar. */
  cancelledAt: string | null;
  /** The call is behind the rep: its recording ended, or it started more than an hour ago. */
  over: boolean;
  report: {
    status: ReportStatus;
    content: Report | null;
    /** The step a running report is on. */
    step?: ReportStep | null;
    /** The run was cut off, and can be started again. */
    stalled?: boolean;
    /** Why the last run could not replace this report. */
    failed?: string | null;
    /** What the last run found that the one before did not. */
    changes?: ReportChanges | null;
  } | null;
  bot: { callId: string; status: BotStatus; joinAt: string | null; note: string | null } | null;
  /** How the rep chose to record it, when not by the bot. */
  recordBy: Exclude<RecordBy, "bot"> | null;
}

type Row = Record<string, unknown>;

const str = (v: unknown) => (typeof v === "string" ? v : null);

function parse<T>(v: unknown): T | null {
  if (typeof v !== "string") return null;
  try {
    return JSON.parse(v) as T;
  } catch {
    return null;
  }
}

/** The stored report, or null for one that holds only notes, as runs that broke once saved. */
function toReport(v: unknown): Report | null {
  const report = parse<Report>(v);
  return report?.company ? report : null;
}

function toReportRow(r: Row, now: Date): NonNullable<BookedCall["report"]> {
  const status = r.report_status as ReportStatus;
  const run = parse<{ step?: ReportStep; failed?: string; changes?: ReportChanges }>(r.report_run);
  return {
    status,
    content: toReport(r.report_content),
    step: run?.step ?? null,
    stalled: status === "researching" && String(r.report_updated_at) < new Date(now.getTime() - RUN_STALLED_MS).toISOString(),
    failed: run?.failed ?? null,
    changes: run?.changes ?? null,
  };
}

function toCall(r: Row, now: Date): BookedCall {
  const payload = parse<{ prospectName?: string; prospectEmail?: string; website?: string }>(r.payload) ?? {};
  return {
    bookingId: String(r.id),
    prospect: {
      name: payload.prospectName ?? str(r.prospect_email) ?? "Unnamed prospect",
      email: str(r.prospect_email) ?? payload.prospectEmail ?? "",
      website: str(r.prospect_website) ?? payload.website ?? "",
    },
    meetingUrl: str(r.meeting_url),
    startsAt: str(r.starts_at),
    cancelledAt: str(r.cancelled_at),
    over: r.recorded === 1 || (typeof r.starts_at === "string" && r.starts_at < upcomingCutoff(now)),
    report: r.report_status ? toReportRow(r, now) : null,
    bot: r.call_status ? { callId: String(r.call_id), status: r.call_status as BotStatus, joinAt: str(r.join_at), note: str(r.call_note) } : null,
    recordBy: r.record_by === "computer" ? "computer" : r.record_by === "none" ? "off" : null,
  };
}

/**
 * SQL that is 1 once the call's recording ended. Recall's end-of-recording event writes the notes row.
 * A row from before the call's time belongs to an earlier meeting that was then moved.
 */
export const recordingEnded = (match: string, startsAt: string) =>
  `EXISTS (SELECT 1 FROM call_notes n WHERE ${match} AND julianday(n.created_at) >= julianday(${startsAt}, '-15 minutes'))`;
const RECORDED = recordingEnded("n.booking_id = b.id", "b.starts_at");

const select = (content: string) => `SELECT b.id, b.payload, b.prospect_email, b.prospect_website, b.meeting_url, b.starts_at, b.cancelled_at, b.record_by,
  r.status AS report_status, r.run AS report_run, r.updated_at AS report_updated_at, ${content},
  ${RECORDED} AS recorded,
  c.id AS call_id, c.status AS call_status, c.join_at, c.note AS call_note
  FROM bookings b LEFT JOIN reports r ON r.booking_id = b.id LEFT JOIN calls c ON c.booking_id = b.id`;
/** Bookings that belong in lists: not ruled out as a sales call, skipped, or removed by a rep. */
const LISTED = "b.hidden IS NULL";
const SELECT = select("r.content AS report_content");

/** With no recording to say it ended, a call counts as coming up until an hour after it starts. */
const UPCOMING_GRACE_MS = 60 * 60 * 1000;
const upcomingCutoff = (now: Date) => new Date(now.getTime() - UPCOMING_GRACE_MS).toISOString();

/** What the prospect wrote on the booking form, word for word. Only the rep's report shows it. */
export async function formAnswers(db: Client, bookingId: string): Promise<FormAnswer[]> {
  const { rows } = await db.execute({ sql: "SELECT form_answers FROM bookings WHERE id = ?", args: [bookingId] });
  return parse<FormAnswer[]>(rows[0]?.form_answers) ?? [];
}

/** Coming-up calls soonest first, then past and cancelled calls newest first. */
export async function bookedCalls(db: Client, now: Date = new Date(), limit = 100): Promise<{ upcoming: BookedCall[]; past: BookedCall[] }> {
  const cutoff = upcomingCutoff(now);
  const [up, past] = await Promise.all([
    db.execute({ sql: `${SELECT} WHERE ${LISTED} AND b.cancelled_at IS NULL AND b.starts_at >= ? AND NOT ${RECORDED} ORDER BY b.starts_at ASC LIMIT ?`, args: [cutoff, limit] }),
    db.execute({ sql: `${SELECT} WHERE ${LISTED} AND (b.cancelled_at IS NOT NULL OR b.starts_at IS NULL OR b.starts_at < ? OR ${RECORDED}) ORDER BY b.starts_at DESC LIMIT ?`, args: [cutoff, limit] }),
  ]);
  return { upcoming: up.rows.map((r) => toCall(r as Row, now)), past: past.rows.map((r) => toCall(r as Row, now)) };
}

/** Coming-up calls whose report is made, soonest first: the prospects a rep can practice with. */
export async function callsToPractice(db: Client, now: Date = new Date(), limit = 100): Promise<BookedCall[]> {
  const { rows } = await db.execute({
    sql: `${SELECT} WHERE b.cancelled_at IS NULL AND b.starts_at >= ? AND NOT ${RECORDED} AND r.content IS NOT NULL ORDER BY b.starts_at ASC LIMIT ?`,
    args: [upcomingCutoff(now), limit],
  });
  return rows.map((r) => toCall(r as Row, now));
}

/** A call for a list: the company its report found, without the report itself. */
export type ListedCall = BookedCall & { company: string | null };

/** Every call, in `bookedCalls` order. The reports' text stays in the database, so a long history loads quickly. */
export async function allCalls(db: Client, now: Date = new Date()): Promise<{ upcoming: ListedCall[]; past: ListedCall[] }> {
  const { rows } = await db.execute(`${select("json_extract(r.content, '$.company.name') AS company")} WHERE ${LISTED} ORDER BY b.starts_at DESC`);
  const calls = rows.map((r) => ({ ...toCall(r as Row, now), company: str(r.company) }));
  const isUpcoming = (c: ListedCall) => !c.cancelledAt && c.startsAt !== null && !c.over;
  return { upcoming: calls.filter(isUpcoming).reverse(), past: calls.filter((c) => !isUpcoming(c)) };
}

/** Whose calendar each booking's meeting is on: booking id to user ids. */
export async function bookingOwners(db: Client): Promise<Map<string, string[]>> {
  const { rows } = await db.execute(
    `SELECT DISTINCT k.booking_id, c.user_id FROM calendar_bots k JOIN calendars c ON c.id = k.calendar_id
      WHERE k.booking_id IS NOT NULL ORDER BY k.booking_id, c.user_id`,
  );
  const owners = new Map<string, string[]>();
  for (const r of rows) owners.set(String(r.booking_id), [...(owners.get(String(r.booking_id)) ?? []), String(r.user_id)]);
  return owners;
}

/** What the desktop app shows of a call. */
export interface AppCall {
  bookingId: string;
  name: string;
  /** Who booked it. Null when the booking doesn't say. */
  person: string | null;
  startsAt: string;
  meetingUrl: string | null;
}

/** Calls the rep may take, soonest first: on their own calendar, or on nobody's. */
async function repCalls(db: Client, userId: string, now: Date): Promise<(AppCall & { over: boolean })[]> {
  const [{ upcoming, past }, owners] = await Promise.all([allCalls(db, now), bookingOwners(db)]);
  return [...past.reverse(), ...upcoming].flatMap((c) => {
    if (!c.startsAt || c.cancelledAt || !(owners.get(c.bookingId)?.includes(userId) ?? true)) return [];
    const { name: prospectName, email, website } = c.prospect;
    const name = callName({ company: c.company, prospectName, email, website });
    return [{ bookingId: c.bookingId, name, person: personName(prospectName, email), startsAt: c.startsAt, meetingUrl: c.meetingUrl, over: c.over }];
  });
}

const forApp = ({ over: _, ...call }: AppCall & { over: boolean }): AppCall => call;

/** The rep's next call. One that began under an hour ago still counts. */
export async function nextCall(db: Client, userId: string, now: Date = new Date()): Promise<AppCall | null> {
  const next = (await repCalls(db, userId, now)).find((c) => !c.over);
  return next ? forApp(next) : null;
}

/** The rep's calls of one day, which starts and ends where the rep is. Ones already over are in it: a call can drop and be joined again. */
export async function callsBetween(db: Client, userId: string, from: Date, to: Date, now: Date = new Date()): Promise<AppCall[]> {
  const inside = (c: AppCall) => Date.parse(c.startsAt) >= from.getTime() && Date.parse(c.startsAt) < to.getTime();
  return (await repCalls(db, userId, now)).filter(inside).map(forApp);
}

/**
 * The calls a computer recording may belong to instead of this one, closest in
 * time first, as calls its rep may take. Null when nothing here can be moved, or
 * the viewer neither recorded it nor owns the company.
 */
export async function otherCallsFor(db: Client, bookingId: string, viewer: Viewer, now: Date = new Date()): Promise<AppCall[] | null> {
  const { rows } = await db.execute({
    sql: `SELECT d.user_id, d.started_at FROM desktop_recordings d
      JOIN call_notes n ON n.booking_id = d.booking_id AND n.status IN ('ready', 'failed') AND n.typed IS NULL AND n.recording_deleted_at IS NULL
      WHERE d.booking_id = ? AND d.started_at IS NOT NULL AND d.status IN ('transcribed', 'noted') ORDER BY d.started_at DESC LIMIT 1`,
    args: [bookingId],
  });
  const made = rows[0];
  if (!made || !(viewer.owner || made.user_id === viewer.userId)) return null;
  const away = (c: AppCall) => Math.abs(Date.parse(c.startsAt) - Date.parse(String(made.started_at)));
  return (await repCalls(db, String(made.user_id), now))
    .filter((c) => c.bookingId !== bookingId)
    .sort((a, b) => away(a) - away(b))
    .slice(0, 20)
    .map(forApp);
}

/** Asks the API server to move a computer recording to another call. `left` is what could not follow it. */
export async function moveRecording(orgId: string, from: string, to: string, cookie: string | null, env: Env = process.env, fetcher: typeof fetch = fetch): Promise<{ left: string[] } | { error: string }> {
  const res = await forward(`/orgs/${orgId}/bookings/${encodeURIComponent(from)}/move-recording`, { method: "POST", cookie, body: JSON.stringify({ to }) }, env, fetcher);
  const body = (await res.json().catch(() => ({}))) as { left?: string[]; message?: string };
  if (res.ok) return { left: body.left ?? [] };
  return { error: res.status === 409 && body.message ? body.message : "The recording could not be moved. Try again in a moment." };
}

/**
 * How each call booked since a day ended, or null for one with no outcome yet:
 * every listed call that is over, or already has an outcome. An owner gets the
 * company's; anyone else gets the calls on their own calendar, or that they
 * recorded when no calendar holds them.
 */
export async function callOutcomes(db: Client, viewer: Viewer, since: Date | null, now: Date = new Date()): Promise<(DealStage | null)[]> {
  const [{ rows }, owners] = await Promise.all([
    db.execute({
      sql: `SELECT b.id, d.stage, d.updated_by FROM bookings b LEFT JOIN deals d ON d.booking_id = b.id
        WHERE ${LISTED} AND b.cancelled_at IS NULL AND (b.starts_at < ? OR d.stage IS NOT NULL OR ${RECORDED})
          AND julianday(b.starts_at) >= julianday(?)`,
      args: [upcomingCutoff(now), since?.toISOString() ?? "0001-01-01"],
    }),
    bookingOwners(db),
  ]);
  const mine = (r: Row) => owners.get(String(r.id))?.includes(viewer.userId) ?? r.updated_by === viewer.userId;
  return rows.filter((r) => viewer.owner || mine(r as Row)).map((r) => str(r.stage) as DealStage | null);
}

/** Whether the org has any booking at all, cancelled or not: samples show only before the first. */
export async function hasBookings(db: Client): Promise<boolean> {
  return (await db.execute("SELECT 1 FROM bookings LIMIT 1")).rows.length > 0;
}

/** Whether the research has nothing to go on: no website, or one that gave no facts at all. */
export function needsWebsite(call: BookedCall): boolean {
  if (call.cancelledAt || call.report?.status === "researching") return false;
  return !call.prospect.website || (call.report?.status === "incomplete" && call.report.content?.facts.length === 0);
}

/** One booking with its report, or null. */
export async function bookedCall(db: Client, bookingId: string, now: Date = new Date()): Promise<BookedCall | null> {
  const r = (await db.execute({ sql: `${SELECT} WHERE b.id = ?`, args: [bookingId] })).rows[0];
  return r ? toCall(r as Row, now) : null;
}

/** How long before its start a call counts as live, and how long after. */
export const LIVE_WINDOW = { beforeMs: 15 * 60 * 1000, afterMs: 2 * 60 * 60 * 1000 };

/** The call has started and no recording of it will come: no bot was going, or the time it had to finish is over. */
export function noRecordingComing(call: Pick<BookedCall, "startsAt" | "cancelledAt" | "bot">, now: Date = new Date()): boolean {
  if (call.cancelledAt) return false;
  if (!call.startsAt) return call.bot?.status !== "scheduled";
  const since = now.getTime() - Date.parse(call.startsAt);
  return since > (call.bot?.status === "scheduled" ? LIVE_WINDOW.afterMs : 0);
}

/** The meeting platform's name from its link, for display. */
export function platformName(url: string | null): string | null {
  if (!url) return null;
  try {
    const host = new URL(url).hostname;
    if (host.endsWith("zoom.us")) return "Zoom";
    if (host === "meet.google.com") return "Google Meet";
    if (host.endsWith("teams.microsoft.com") || host.endsWith("teams.live.com")) return "Microsoft Teams";
    return null;
  } catch {
    return null;
  }
}

/** Asks the API server to run a booking's report again, from `website` when given; it answers at once and researches in the background. */
export async function rerunReport(
  orgId: string,
  bookingId: string,
  cookie: string | null,
  env: Env = process.env,
  fetcher: typeof fetch = fetch,
  website?: string,
): Promise<{ ok: true } | { error: string }> {
  const body = website === undefined ? undefined : JSON.stringify({ website });
  const res = await forward(`/orgs/${orgId}/bookings/${encodeURIComponent(bookingId)}/report`, { method: "POST", cookie, body }, env, fetcher);
  if (res.ok) return { ok: true };
  if (res.status === 400) {
    const { message } = (await res.json().catch(() => ({}))) as { message?: string };
    if (message) return { error: message };
  }
  if (res.status === 409) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    return { error: body.error === "cancelled" ? "This meeting was cancelled." : "This report is being made right now." };
  }
  return { error: "The report could not be started again. Try again in a moment." };
}

/** Sends what the rep gave for a call with no recording: typed notes, or a transcript with their speakers marked. The API server writes the notes and the page in the background. */
export async function sendCallWords(
  orgId: string,
  bookingId: string,
  words: { text: string } | { transcript: string; reps: string[] },
  cookie: string | null,
  env: Env = process.env,
  fetcher: typeof fetch = fetch,
): Promise<{ ok: true } | { error: string }> {
  const res = await forward(`/orgs/${orgId}/bookings/${encodeURIComponent(bookingId)}/notes`, { method: "POST", cookie, body: JSON.stringify(words) }, env, fetcher);
  if (res.ok) return { ok: true };
  const body = (await res.json().catch(() => ({}))) as { message?: string };
  // A too long note and a second press say what is wrong; anything else is worth another try.
  return { error: [400, 409].includes(res.status) && body.message ? `${body.message}.` : "That could not be saved. Try again in a moment." };
}

export type AddedBot = { ok: true } | { error: string };

const BOT_FAILED = "The bot could not be added. Try again in a moment.";

/** Asks the API server to add a bot to a call that has none. */
export async function addBot(
  orgId: string,
  bookingId: string,
  cookie: string | null,
  env: Env = process.env,
  fetcher: typeof fetch = fetch,
): Promise<AddedBot> {
  const res = await forward(`/orgs/${orgId}/bookings/${encodeURIComponent(bookingId)}/bot`, { method: "POST", cookie }, env, fetcher);
  return botAnswer(res, BOT_FAILED);
}

/** What the API server said about a call's bot: it is coming, or why not. */
async function botAnswer(res: Response, failed: string): Promise<AddedBot> {
  const body = (await res.json().catch(() => ({}))) as { status?: BotStatus; note?: string | null; error?: string; message?: string };
  if (res.ok) return body.status === "scheduled" || body.status === "pending" ? { ok: true } : { error: body.note ?? failed };
  return { error: res.status === 409 && body.message ? body.message : failed };
}

/** Sets how a call is recorded. Any way but the bot takes its bot away. */
export async function setRecordBy(orgId: string, bookingId: string, by: RecordBy, cookie: string | null, env: Env = process.env, fetcher: typeof fetch = fetch): Promise<AddedBot> {
  const body = JSON.stringify({ by: by === "off" ? "none" : by });
  const res = await forward(`/orgs/${orgId}/bookings/${encodeURIComponent(bookingId)}/record-by`, { method: "POST", cookie, body }, env, fetcher);
  if (by !== "bot" && res.ok) return { ok: true };
  return botAnswer(res, by === "bot" ? BOT_FAILED : "The bot could not be taken off this call, so nothing changed. Try again in a moment.");
}

export type RemovedCalls = { ok: true } | { error: string };

/** Asks the API server to take calls off the lists, or with `undo` to put them back. Their data stays. */
export async function removeCalls(
  orgId: string,
  ids: string[],
  options: { notSales?: boolean; undo?: boolean },
  cookie: string | null,
  env: Env = process.env,
  fetcher: typeof fetch = fetch,
): Promise<RemovedCalls> {
  const res = await forward(`/orgs/${orgId}/bookings/remove`, { method: "POST", cookie, body: JSON.stringify({ ids, ...options }) }, env, fetcher);
  if (res.ok) return { ok: true };
  return { error: options.undo ? "This could not be undone. Try again in a moment." : "This could not be removed. Try again in a moment." };
}

/** The bot as a Calls row draws it. */
export function rowBot(call: BookedCall): RowBot {
  const bot = call.bot;
  if (call.recordBy) return { state: call.recordBy, joinAt: null };
  if (!bot || bot.status === "no_bot") return { state: "none", joinAt: null };
  if (bot.status === "scheduled") return { state: "on", joinAt: bot.joinAt };
  return { state: bot.status === "failed" ? "failed" : "setup", joinAt: null };
}
