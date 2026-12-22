import { forward } from "./api";

type Env = Record<string, string | undefined>;

/** `ready`: a practice call can start. `waiting`: the report is not made yet. `off`: practice calls are not set up. */
export type PracticeState = "ready" | "waiting" | "off";

/** Asks the API server whether a rep can practice this booking's call. */
export async function practiceState(
  orgId: string,
  bookingId: string,
  cookie: string | null,
  env: Env = process.env,
  fetcher: typeof fetch = fetch,
): Promise<PracticeState> {
  const res = await forward(`/orgs/${orgId}/bookings/${encodeURIComponent(bookingId)}/practice`, { cookie }, env, fetcher);
  if (!res.ok) return "off";
  return ((await res.json()) as { ready: boolean }).ready ? "ready" : "waiting";
}
