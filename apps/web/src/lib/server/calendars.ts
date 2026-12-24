import type { CalendarEvent, CalendarPlatform, CalendarsView, SkipScope } from "../calendars";
import { apiBase, forward } from "./api";

type Env = Record<string, string | undefined>;

/**
 * The rep's calendars (every calendar in the company for an owner). Null when
 * this web app has no API server, or the API server has no calendar sign-in set up.
 */
export async function loadCalendars(
  orgId: string,
  cookie: string | null,
  env: Env = process.env,
  fetcher: typeof fetch = fetch,
): Promise<{ view: CalendarsView } | { error: string } | null> {
  if (!apiBase(env)) return null;
  const res = await forward(`/orgs/${orgId}/calendars`, { cookie }, env, fetcher);
  if (res.status === 503) return null;
  if (!res.ok) return { error: await message(res, "Your calendars could not be read. Try again in a moment.") };
  return { view: (await res.json()) as CalendarsView };
}

/** The calendar's coming meetings, soonest first, with whether each gets a bot. */
export async function loadEvents(
  orgId: string,
  calendarId: string,
  cookie: string | null,
  env: Env = process.env,
  fetcher: typeof fetch = fetch,
): Promise<CalendarEvent[] | { error: string }> {
  const res = await forward(`/orgs/${orgId}/calendars/${encodeURIComponent(calendarId)}/events`, { cookie }, env, fetcher);
  if (!res.ok) return { error: await message(res, "Your meetings could not be read. Try again in a moment.") };
  return ((await res.json()) as { events: CalendarEvent[] }).events;
}

/** A sign-in address on this machine, which only a local test server answers with. */
const LOCAL = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//;

/** Starts the rep's sign-in: the address of the calendar provider's sign-in page. */
export async function startConnect(
  orgId: string,
  platform: CalendarPlatform,
  cookie: string | null,
  env: Env = process.env,
  fetcher: typeof fetch = fetch,
): Promise<{ url: string } | { error: string }> {
  const res = await forward(`/orgs/${orgId}/calendars/connect`, { method: "POST", cookie, body: JSON.stringify({ platform }) }, env, fetcher);
  if (!res.ok) return { error: await message(res, "The calendar sign-in could not start. Try again in a moment.") };
  const { url } = (await res.json()) as { url: string };
  if (!/^https:\/\//.test(url) && !LOCAL.test(url)) return { error: "The calendar sign-in could not start. Try again in a moment." };
  return { url };
}

/** Hands the provider's answer to the API server with this person's session: only who started the sign-in can finish it. */
export async function finishConnect(
  state: string | null,
  code: string | null,
  cookie: string | null,
  env: Env = process.env,
  fetcher: typeof fetch = fetch,
): Promise<"connected" | "failed"> {
  if (!state || !code) return "failed";
  const res = await forward("/calendar/oauth/finish", { method: "POST", cookie, body: JSON.stringify({ state, code }) }, env, fetcher);
  return res.ok && ((await res.json()) as { connected?: boolean }).connected === true ? "connected" : "failed";
}

/** Disconnects a calendar; its meetings' bots are removed with it. */
export async function removeCalendar(
  orgId: string,
  calendarId: string,
  cookie: string | null,
  env: Env = process.env,
  fetcher: typeof fetch = fetch,
): Promise<{ ok: true } | { error: string }> {
  const res = await forward(`/orgs/${orgId}/calendars/${encodeURIComponent(calendarId)}`, { method: "DELETE", cookie }, env, fetcher);
  if (!res.ok) return { error: await message(res, "The calendar could not be disconnected. Try again in a moment.") };
  return { ok: true };
}

/** Skips a meeting (or its series), or undoes that; the API server removes or brings back its bot. */
export async function setSkip(
  orgId: string,
  calendarId: string,
  eventId: string,
  scope: SkipScope,
  skip: boolean,
  cookie: string | null,
  env: Env = process.env,
  fetcher: typeof fetch = fetch,
): Promise<{ ok: true } | { error: string }> {
  const res = await forward(
    `/orgs/${orgId}/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}/skip`,
    { method: skip ? "POST" : "DELETE", cookie, body: JSON.stringify({ scope }) },
    env,
    fetcher,
  );
  if (res.status === 404) return { error: "That meeting is no longer on your calendar." };
  if (!res.ok) return { error: await message(res, "That meeting could not be changed. Try again in a moment.") };
  return { ok: true };
}

/** Marks a meeting a sales call (it gets a report and a bot) or not (nothing, or a bot alone with `bot`); null goes back to Prepwon's guess. */
export async function setSales(
  orgId: string,
  calendarId: string,
  eventId: string,
  mark: { sales: boolean | null; bot?: boolean },
  cookie: string | null,
  env: Env = process.env,
  fetcher: typeof fetch = fetch,
): Promise<{ ok: true } | { error: string }> {
  const res = await forward(
    `/orgs/${orgId}/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}/sales`,
    { method: "POST", cookie, body: JSON.stringify(mark) },
    env,
    fetcher,
  );
  if (res.status === 404) return { error: "That meeting is no longer on your calendar." };
  if (!res.ok) return { error: await message(res, "That meeting could not be changed. Try again in a moment.") };
  return { ok: true };
}

async function message(res: Response, fallback: string): Promise<string> {
  if (res.status === 404) return "That calendar is not connected any more.";
  try {
    const body = (await res.json()) as { message?: unknown };
    if (typeof body.message === "string" && res.status >= 500) return body.message;
  } catch {
    // Not JSON: use the fallback.
  }
  return fallback;
}
