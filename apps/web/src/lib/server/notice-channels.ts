import { apiBase, forward } from "./api";

type Env = Record<string, string | undefined>;

/** The chat apps a rep can get their notices in. */
export type ChatPlatform = "slack" | "teams" | "telegram" | "discord";
export const CHAT_PLATFORMS: readonly ChatPlatform[] = ["slack", "teams", "telegram", "discord"];
export const isChatPlatform = (v: string): v is ChatPlatform => (CHAT_PLATFORMS as readonly string[]).includes(v);

export type ChatChannel = { platform: ChatPlatform; label: string | null; createdAt: string };
/** Which chat apps this server runs, and which the rep has linked. */
export type ChatView = { platforms: ChatPlatform[]; channels: ChatChannel[] };
/** What the rep does next: Slack's or Discord's sign-in, or a code to send the Teams or Telegram bot. */
export type ChatStep = { kind: "redirect"; url: string } | { kind: "code"; url: string; code: string };

/** Only these hosts may be sent to: Slack's and Discord's sign-in, a Telegram link, the Teams app page. */
const ALLOWED = /^https:\/\/(slack\.com|discord\.com|t\.me|teams\.microsoft\.com)\//;
/** A sign-in address on this machine, which only a local test server answers with. */
const LOCAL = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//;

/** The rep's linked chat apps. Null when this web app has no API server, or it runs no chat app. */
export async function loadChatChannels(
  orgId: string,
  cookie: string | null,
  env: Env = process.env,
  fetcher: typeof fetch = fetch,
): Promise<{ view: ChatView } | { error: string } | null> {
  if (!apiBase(env)) return null;
  const res = await forward(`/orgs/${orgId}/notice-channels`, { cookie }, env, fetcher);
  if (res.status === 503) return null;
  if (!res.ok) return { error: "Your chat apps could not be read. Try again in a moment." };
  return { view: (await res.json()) as ChatView };
}

/** Starts linking a chat app for the rep. */
export async function startChatConnect(
  orgId: string,
  platform: ChatPlatform,
  cookie: string | null,
  env: Env = process.env,
  fetcher: typeof fetch = fetch,
): Promise<ChatStep | { error: string }> {
  const failed = { error: "That didn't work: the link could not start. Try again in a moment." };
  const res = await forward(`/orgs/${orgId}/notice-channels/${platform}/connect`, { method: "POST", cookie }, env, fetcher);
  if (!res.ok) return failed;
  const step = (await res.json()) as ChatStep;
  if (!ALLOWED.test(step.url) && !(step.kind === "redirect" && LOCAL.test(step.url))) return failed;
  if (step.kind === "code" && !/^[A-Z0-9]{4,16}$/.test(step.code)) return failed;
  return step;
}

/** The chat apps linked by a sign-in page. */
export type SignInPlatform = "slack" | "discord";

/**
 * Hands Slack's or Discord's answer to the API server with this person's
 * session: only who started the sign-in can finish it. `next` is Discord's
 * second step, adding Prepwon to a server.
 */
export async function finishChatConnect(
  platform: SignInPlatform,
  query: URLSearchParams,
  cookie: string | null,
  env: Env = process.env,
  fetcher: typeof fetch = fetch,
): Promise<{ result: string } | { next: string }> {
  const [state, code] = [query.get("state"), query.get("code")];
  if (!state || !code) return { result: "failed" };
  const body = JSON.stringify({ state, code, ...(query.has("added") ? { addedToServer: true } : {}) });
  const res = await forward(`/notices/${platform}/finish`, { method: "POST", cookie, body }, env, fetcher);
  if (!res.ok) return { result: "failed" };
  const { result, next } = (await res.json()) as { result?: string; next?: string };
  if (next && ALLOWED.test(next)) return { next };
  return { result: result && /^[a-z]+$/.test(result) ? result : "failed" };
}

/** Stops the rep's notices in that chat app. */
export async function removeChatChannel(
  orgId: string,
  platform: ChatPlatform,
  cookie: string | null,
  env: Env = process.env,
  fetcher: typeof fetch = fetch,
): Promise<{ ok: true } | { error: string }> {
  const res = await forward(`/orgs/${orgId}/notice-channels/${platform}`, { method: "DELETE", cookie }, env, fetcher);
  if (!res.ok && res.status !== 404) return { error: "That chat app could not be disconnected. Try again in a moment." };
  return { ok: true };
}
