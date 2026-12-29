import type { KeepAnswers, KeepKey } from "@prepwon/domain";
import { apiBase, forward } from "./api";

type Env = Record<string, string | undefined>;
export type KeepsResult = { ok: true; answers: KeepAnswers } | { ok: false; error: string };

/** What the org tells its clients they keep, or null when the API server cannot say. */
export async function loadKeeps(orgId: string, cookie: string | null, env: Env = process.env, fetcher: typeof fetch = fetch): Promise<KeepAnswers | null> {
  if (!apiBase(env)) return null;
  const res = await forward(`/orgs/${orgId}/company/keeps`, { cookie }, env, fetcher);
  return res.ok ? ((await res.json()) as { answers: KeepAnswers }).answers : null;
}

export async function saveKeeps(orgId: string, cookie: string | null, answers: Record<KeepKey, string>, env: Env = process.env, fetcher: typeof fetch = fetch): Promise<KeepsResult> {
  const res = await forward(`/orgs/${orgId}/company/keeps`, { method: "PUT", cookie, body: JSON.stringify({ answers }) }, env, fetcher);
  const data = (await res.json().catch(() => ({}))) as { answers?: KeepAnswers; message?: string };
  if (res.ok) return { ok: true, answers: data.answers ?? {} };
  return { ok: false, error: data.message?.replace(/^[a-zA-Z.]+: /, "") ?? "That did not work. Try again in a moment." };
}
