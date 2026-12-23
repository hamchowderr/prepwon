import type { ControlDb } from "@prepwon/db";
import { type Line, matchPlaybook, MIN_REVIEW_SECONDS, PLAYBOOK_TEMPLATES, practiceProgress, type PracticeProgress, type PracticeReview, PROGRESS_CALLS } from "@prepwon/domain";
import type { SoundState } from "@/components/app/call-conversation";
import { type PracticeMisses, practiceMisses } from "@/lib/practice";
import { forward } from "./api";

type Env = Record<string, string | undefined>;

/** `ready`: a practice call can start. `waiting`: the report is not made yet. `off`: practice calls are not set up. */
export type PracticeState = "ready" | "waiting" | "off";

/** Asks the API server whether a rep can practice this booking's call, or an industry's with a null booking, and whether calls keep their sound. */
export async function practiceState(
  orgId: string,
  bookingId: string | null,
  cookie: string | null,
  env: Env = process.env,
  fetcher: typeof fetch = fetch,
): Promise<{ state: PracticeState; audio: boolean }> {
  const res = await forward(`/orgs/${orgId}${bookingId === null ? "" : `/bookings/${encodeURIComponent(bookingId)}`}/practice`, { cookie }, env, fetcher);
  if (!res.ok) return { state: "off", audio: false };
  const { ready, audio } = (await res.json()) as { ready: boolean; audio?: boolean };
  return { state: ready ? "ready" : "waiting", audio: audio === true };
}

type Db = Awaited<ReturnType<ControlDb["openOrgDb"]>>;

/** Who is looking: a rep sees their own practice calls, an owner sees everyone's. */
export interface Viewer {
  userId: string;
  owner: boolean;
}

/**
 * `arriving`: the call ended (or is still going) and its words are not in yet.
 * `short`: under a minute. `unheard`: long enough, but nothing the rep said came through.
 * `lost`: they never came. `stuck` reviews count as `failed`, so they can be run again.
 */
export type ReviewState = "arriving" | "lost" | "writing" | "ready" | "failed" | "short" | "unheard";

export interface PracticeCall {
  id: string;
  bookingId: string | null;
  /** Who the owner was; null parts on a call saved without them. */
  owner: { name: string | null; business: string | null; industry: string | null; manner: string | null };
  userId: string;
  startedAt: string;
  seconds: number | null;
  state: ReviewState;
  /** The owner's side, given only once there is a review. */
  review: PracticeReview | null;
}

/** A call ends at 15 minutes; past this, its words are not coming. */
const LOST_MS = 20 * 60_000;
/** The server lets a review be run again after two minutes. */
export const STUCK_MS = 2 * 60_000;

const text = (v: unknown) => (typeof v === "string" ? v : null);

function toPracticeCall(r: Record<string, unknown>, now: number): PracticeCall {
  const since = (v: unknown) => now - Date.parse(String(v));
  const saved = r.review_status as "writing" | "ready" | "failed" | "short" | null;
  let state: ReviewState;
  if (saved === "writing") state = since(r.reviewed_at) > STUCK_MS ? "failed" : "writing";
  // The server gives both the one status.
  else if (saved === "short" && typeof r.seconds === "number" && r.seconds >= MIN_REVIEW_SECONDS) state = "unheard";
  else state = saved ?? (since(r.started_at ?? r.created_at) > LOST_MS ? "lost" : "arriving");
  return {
    id: String(r.id),
    bookingId: r.booking_id === null ? null : String(r.booking_id),
    owner: { name: text(r.owner_name), business: text(r.owner_business), industry: text(r.owner_industry), manner: text(r.owner_manner) },
    userId: String(r.user_id),
    startedAt: String(r.started_at ?? r.created_at),
    seconds: typeof r.seconds === "number" ? r.seconds : null,
    state,
    review: state === "ready" ? (JSON.parse(String(r.review)) as PracticeReview) : null,
  };
}

const COLUMNS =
  "id, booking_id, user_id, seconds, created_at, started_at, review_status, review, reviewed_at, json_extract(owner, '$.name') AS owner_name, json_extract(owner, '$.business') AS owner_business, json_extract(owner, '$.industry') AS owner_industry, json_extract(owner, '$.manner') AS owner_manner";

/** One practice call the viewer may see, with everything said on it and where its sound stands, or null. */
export async function practiceCall(db: Db, id: string, viewer: Viewer, now = Date.now()): Promise<(PracticeCall & { lines: Line[]; sound: SoundState | null }) | null> {
  const r = (await db.execute({ sql: `SELECT ${COLUMNS}, transcript, audio_status FROM practice_calls WHERE id = ? AND (? OR user_id = ?)`, args: [id, viewer.owner, viewer.userId] })).rows[0];
  return r ? { ...toPracticeCall(r, now), lines: r.transcript === null ? [] : (JSON.parse(String(r.transcript)) as Line[]), sound: r.audio_status as SoundState | null } : null;
}

/** Practice calls that connected, newest first: one booking's, or every one with no booking given. */
export async function practiceCalls(db: Db, bookingId: string | null, viewer: Viewer, now = Date.now()): Promise<PracticeCall[]> {
  const { rows } = await db.execute({
    sql: `SELECT ${COLUMNS} FROM practice_calls WHERE (? IS NULL OR booking_id = ?) AND status != 'waiting' AND (? OR user_id = ?) ORDER BY started_at DESC`,
    args: [bookingId, bookingId, viewer.owner, viewer.userId],
  });
  return rows.map((r) => toPracticeCall(r, now));
}

/** How the viewer is doing in practice, or everyone when an owner looks, by user id. People with no reviewed calls are left out. */
export async function progressByUser(db: Db, viewer: Viewer): Promise<Map<string, PracticeProgress>> {
  const { rows } = await db.execute({
    sql: `SELECT user_id, review FROM (
        SELECT user_id, review, row_number() OVER (PARTITION BY user_id ORDER BY started_at DESC) AS n
        FROM practice_calls WHERE review_status = 'ready' AND (? OR user_id = ?)
      ) WHERE n <= ? ORDER BY user_id, n`,
    args: [viewer.owner, viewer.userId, PROGRESS_CALLS],
  });
  const reviews = Map.groupBy(rows, (r) => String(r.user_id));
  return new Map([...reviews].map(([id, own]) => [id, practiceProgress(own.map((r) => JSON.parse(String(r.review)) as PracticeReview))]));
}

/** How many calls in the industry stand in for a booking that was never practiced. */
const STAND_IN_CALLS = 3;

/**
 * What the user missed in practice and should ask on this booking's call: from
 * their latest reviewed practice of it, or from their latest calls in its industry.
 */
export async function missedInPractice(db: Db, { bookingId, industry, userId }: { bookingId: string; industry: string | null; userId: string }): Promise<PracticeMisses | null> {
  const { rows } = await db.execute({
    sql: `SELECT booking_id, review, json_extract(owner, '$.industry') AS industry FROM practice_calls
      WHERE user_id = ? AND review_status = 'ready' ORDER BY booking_id IS ? DESC, started_at DESC LIMIT 100`,
    args: [userId, bookingId],
  });
  const review = (r: (typeof rows)[number]) => JSON.parse(String(r.review)) as PracticeReview;
  if (rows[0]?.booking_id === bookingId) return practiceMisses("booking", [review(rows[0])]);
  // A report's industry is free text, so both sides are compared by the playbook they match.
  const playbook = (name: unknown) => (typeof name === "string" ? matchPlaybook(name, PLAYBOOK_TEMPLATES)?.id : undefined);
  const wanted = playbook(industry);
  if (!wanted) return null;
  return practiceMisses("industry", rows.filter((r) => playbook(r.industry) === wanted).slice(0, STAND_IN_CALLS).map(review));
}

/** Asks the API server to write a failed review again. */
export async function rerunReview(
  orgId: string,
  practiceId: string,
  cookie: string | null,
  env: Env = process.env,
  fetcher: typeof fetch = fetch,
): Promise<boolean> {
  return (await forward(`/orgs/${orgId}/practice/${encodeURIComponent(practiceId)}/review`, { method: "POST", cookie }, env, fetcher)).ok;
}
