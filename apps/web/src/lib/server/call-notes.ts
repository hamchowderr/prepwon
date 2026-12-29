import { type ControlDb, liveCallOf } from "@prepwon/db";
import { type CallReview, type Line, type PriceCheck, stepLines, type YesStep } from "@prepwon/domain";
import { forward } from "./api";
import { STUCK_MS } from "./practice";

type Client = Awaited<ReturnType<ControlDb["openOrgDb"]>>;

/**
 * Notes after the call, read from the org's own database. The server's
 * after-call workflow writes them once Recall's transcript of the recording
 * is done.
 */
export type CallNotesStatus = "transcribing" | "writing" | "ready" | "failed";

export interface CallNotes {
  status: CallNotesStatus;
  error: string | null;
  /** What the rep typed, when there was no recording. */
  typed: string | null;
  notes: {
    summary: string;
    goal: string | null;
    problems: string[];
    agreed: string[];
    nextSteps: { step: string; owner: "rep" | "prospect"; when: string | null }[];
    openQuestions: string[];
    decider?: string | null;
    /** What has to happen on their side between a yes and starting. */
    afterYes?: YesStep[];
    /** One real time a problem happened, in the owner's words. */
    example?: string | null;
    /** What made them book, in their words. */
    booked?: string | null;
    tried?: string | null;
  } | null;
  /** How the plan sounded before the price, as the live call heard it. Null when it was not asked. */
  plan: Pick<PriceCheck, "rating" | "missing"> | null;
  followUp: "drafted" | "kept" | "skipped" | "failed" | null;
  crm: "written" | "skipped" | "failed" | null;
  /** The bot recorded it, and nobody deleted that. */
  recorded: boolean;
  /** Nobody but the rep's side joined the call. */
  missed: boolean;
  /** Everything said, with each side marked. Empty before the recording is done, and on calls from before lines were kept. */
  lines: Line[];
  /** The call checked for what practice checks. Null before it starts, and on calls from before there were reviews. */
  review: { status: "writing" | "ready" | "failed" | "skipped"; content: CallReview | null } | null;
}

const str = (v: unknown) => (typeof v === "string" ? v : null);

function parse<T>(v: unknown): T | null {
  if (typeof v !== "string") return null;
  try {
    return JSON.parse(v) as T;
  } catch {
    return null;
  }
}

/** A review cut off while being written counts as failed, so it can be written again. */
function reviewOf(r: Record<string, unknown>, now: number): CallNotes["review"] {
  const saved = r.review_status as NonNullable<CallNotes["review"]>["status"] | null;
  if (!saved) return null;
  const stuck = saved === "writing" && now - Date.parse(String(r.reviewed_at)) > STUCK_MS;
  return { status: stuck ? "failed" : saved, content: saved === "ready" ? parse<CallReview>(r.review) : null };
}

/** The newest notes of a booking's call, or null before its recording is done. */
export async function callNotesFor(db: Client, bookingId: string, now = Date.now()): Promise<CallNotes | null> {
  const r = (await db.execute({ sql: "SELECT * FROM call_notes WHERE booking_id = ? ORDER BY updated_at DESC LIMIT 1", args: [bookingId] })).rows[0];
  if (!r) return null;
  const live = await liveCallOf(db, bookingId);
  return {
    status: r.status as CallNotesStatus,
    error: str(r.error),
    typed: str(r.typed),
    notes: parse<CallNotes["notes"]>(r.notes),
    plan: live?.rating || live?.missing ? { rating: live.rating, missing: live.missing } : null,
    followUp: str(r.follow_up) as CallNotes["followUp"],
    crm: str(r.crm) as CallNotes["crm"],
    recorded: r.recording_id !== null && r.recording_deleted_at === null,
    missed: r.missed === 1,
    lines: parse<Line[]>(r.lines) ?? [],
    review: reviewOf(r, now),
  };
}

/** The steps between a yes and starting, from the notes, or from the live call while the notes have none. */
export async function stepsAfterYes(db: Client, bookingId: string, notes: CallNotes | null): Promise<string[]> {
  const noted = stepLines(notes?.notes?.afterYes);
  return noted.length ? noted : stepLines((await liveCallOf(db, bookingId))?.afterYes);
}

/** Asks the API server to write a real call's failed review again. */
export async function rerunCallReview(orgId: string, bookingId: string, cookie: string | null, env: Record<string, string | undefined> = process.env, fetcher: typeof fetch = fetch): Promise<boolean> {
  return (await forward(`/orgs/${orgId}/bookings/${encodeURIComponent(bookingId)}/call-review`, { method: "POST", cookie }, env, fetcher)).ok;
}
