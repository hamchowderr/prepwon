import type { Client } from "@libsql/client";
import { LIVE_WINDOW, platformName } from "./calls";

/** A call a meeting bot is on now, or joins soon: a booking's bot or a calendar meeting's bot. */
export interface LiveCall {
  /** The id the live room opens by (`/app/live/<callId>`). */
  callId: string;
  source: "booking" | "calendar";
  /** The prospect's name, else the meeting app's. */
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

function prospectName(payload: unknown): string | null {
  if (typeof payload !== "string") return null;
  try {
    return str((JSON.parse(payload) as { prospectName?: unknown }).prospectName);
  } catch {
    return null;
  }
}

/**
 * Every call with a bot that started in the last two hours or starts in the
 * next 15 minutes, soonest first, for the whole team.
 */
export async function liveCalls(db: Client, viewer: Viewer, now: Date = new Date()): Promise<LiveCall[]> {
  const from = new Date(now.getTime() - LIVE_WINDOW.afterMs).toISOString();
  const to = new Date(now.getTime() + LIVE_WINDOW.beforeMs).toISOString();
  const [booked, calendar] = await Promise.all([
    db.execute({
      sql: `SELECT c.id AS call_id, b.id AS booking_id, b.payload, b.prospect_email, b.meeting_url, b.starts_at
        FROM calls c JOIN bookings b ON b.id = c.booking_id
        WHERE c.status = 'scheduled' AND b.cancelled_at IS NULL AND b.starts_at >= ? AND b.starts_at <= ?`,
      args: [from, to],
    }),
    db.execute({
      sql: `SELECT k.id AS call_id, k.booking_id, k.meeting_url, k.starts_at, cal.user_id, cal.email AS rep,
          b.payload, b.prospect_email, b.cancelled_at
        FROM calendar_bots k LEFT JOIN calendars cal ON cal.id = k.calendar_id LEFT JOIN bookings b ON b.id = k.booking_id
        WHERE k.status = 'scheduled' AND k.starts_at >= ? AND k.starts_at <= ?`,
      args: [from, to],
    }),
  ]);
  const calls: LiveCall[] = booked.rows.map((r: Row) => ({
    callId: String(r.call_id),
    source: "booking",
    title: prospectName(r.payload) ?? str(r.prospect_email) ?? "Unnamed Prospect",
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
      title: prospectName(r.payload) ?? str(r.prospect_email) ?? `Meeting On ${platform ?? "A Meeting Link"}`,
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
