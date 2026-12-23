import type { Client } from "@libsql/client";
import { callName } from "@/lib/call-name";
import { LIVE_WINDOW, platformName, recordingEnded } from "./calls";

/** A call a meeting bot is on now, or joins soon: a booking's bot or a calendar meeting's bot. */
export interface LiveCall {
  /** The id the live room opens by (`/app/live/<callId>`). */
  callId: string;
  source: "booking" | "calendar";
  /** The prospect's company or name, as the Calls page names it; for a calendar meeting with no booking, its meeting app. */
  title: string;
  email: string | null;
  platform: string | null;
  startsAt: string;
  /** The rep whose calendar it is on; null for a booking from the booking tool. */
  rep: string | null;
  bookingId: string | null;
}

/** Who is looking: an owner sees every call; a member sees bookings and their own calendar's meetings. */
export interface Viewer {
  userId: string;
  role: string;
}

type Row = Record<string, unknown>;
const str = (v: unknown) => (typeof v === "string" && v ? v : null);

function parsed(v: unknown): Record<string, unknown> {
  if (typeof v !== "string") return {};
  try {
    const out = JSON.parse(v) as unknown;
    return out && typeof out === "object" ? (out as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

/** A booked call's name: the company its report found, else the guest, their website or their email. */
function bookedName(r: Row): string {
  const report = parsed(r.report) as { company?: { name?: unknown } };
  return callName({
    company: str(report.company?.name),
    prospectName: str(parsed(r.payload).prospectName) ?? "",
    email: str(r.prospect_email) ?? "",
    website: str(r.prospect_website) ?? "",
  });
}

/**
 * Every call with a bot that started in the last two hours or starts in the
 * next 15 minutes, soonest first, for the whole team. A call leaves the list when its recording ends.
 */
export async function liveCalls(db: Client, viewer: Viewer, now: Date = new Date()): Promise<LiveCall[]> {
  const from = new Date(now.getTime() - LIVE_WINDOW.afterMs).toISOString();
  const to = new Date(now.getTime() + LIVE_WINDOW.beforeMs).toISOString();
  const [booked, calendar] = await Promise.all([
    db.execute({
      sql: `SELECT c.id AS call_id, b.id AS booking_id, b.payload, b.prospect_email, b.prospect_website, b.meeting_url, b.starts_at,
          (SELECT content FROM reports WHERE booking_id = b.id LIMIT 1) AS report
        FROM calls c JOIN bookings b ON b.id = c.booking_id
        WHERE c.status = 'scheduled' AND b.cancelled_at IS NULL AND b.hidden IS NULL AND b.starts_at >= ? AND b.starts_at <= ?
          AND NOT ${recordingEnded("n.booking_id = b.id", "b.starts_at")}`,
      args: [from, to],
    }),
    db.execute({
      sql: `SELECT k.id AS call_id, k.booking_id, k.meeting_url, k.starts_at, cal.user_id, cal.email AS rep,
          b.payload, b.prospect_email, b.prospect_website, b.cancelled_at,
          (SELECT content FROM reports WHERE booking_id = b.id LIMIT 1) AS report
        FROM calendar_bots k LEFT JOIN calendars cal ON cal.id = k.calendar_id LEFT JOIN bookings b ON b.id = k.booking_id
        WHERE k.status = 'scheduled' AND k.starts_at >= ? AND k.starts_at <= ?
          AND NOT ${recordingEnded("(n.id = k.id OR n.booking_id = k.booking_id)", "k.starts_at")}`,
      args: [from, to],
    }),
  ]);
  const calls: LiveCall[] = booked.rows.map((r: Row) => ({
    callId: String(r.call_id),
    source: "booking",
    title: bookedName(r),
    email: str(r.prospect_email),
    platform: platformName(str(r.meeting_url)),
    startsAt: String(r.starts_at),
    rep: null,
    bookingId: str(r.booking_id),
  }));
  const seen = new Set(calls.map((c) => c.bookingId).filter(Boolean));
  for (const r of calendar.rows as Row[]) {
    if (str(r.cancelled_at)) continue;
    if (viewer.role !== "owner" && r.user_id !== viewer.userId) continue;
    const bookingId = str(r.booking_id);
    if (bookingId && seen.has(bookingId)) continue;
    const platform = platformName(str(r.meeting_url));
    calls.push({
      callId: String(r.call_id),
      source: "calendar",
      title: bookingId ? bookedName(r) : `Meeting On ${platform ?? "A Meeting Link"}`,
      email: str(r.prospect_email),
      platform,
      startsAt: String(r.starts_at),
      rep: str(r.rep),
      bookingId,
    });
  }
  return calls.sort((a, b) => a.startsAt.localeCompare(b.startsAt));
}

/** "Live · 12 Min", "Live · 1 Hr 5 Min", "Starts In 8 Min" or "Starting Now". */
export function liveLabel(startsAt: string, now: Date = new Date()): string {
  const mins = Math.round((now.getTime() - new Date(startsAt).getTime()) / 60_000);
  if (mins < 0) return `Starts In ${-mins} Min`;
  if (mins === 0) return "Starting Now";
  const h = Math.floor(mins / 60);
  return `Live · ${h ? `${h} Hr ` : ""}${mins % 60 || !h ? `${mins % 60} Min` : ""}`.trimEnd();
}
