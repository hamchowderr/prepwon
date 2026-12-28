import type { PastWork } from "@prepwon/domain";
import { apiBase, forward } from "./api";

type Env = Record<string, string | undefined>;
export type PastWorkResult = { ok: true; work: PastWork[] } | { ok: false; error: string };

/** The org's own finished work, or null when the API server cannot say. */
export async function loadPastWork(orgId: string, cookie: string | null, env: Env = process.env, fetcher: typeof fetch = fetch): Promise<PastWork[] | null> {
  if (!apiBase(env)) return null;
  const res = await forward(`/orgs/${orgId}/company/past-work`, { cookie }, env, fetcher);
  return res.ok ? ((await res.json()) as { work: PastWork[] }).work : null;
}

export async function savePastWork(orgId: string, cookie: string | null, work: PastWork[], env: Env = process.env, fetcher: typeof fetch = fetch): Promise<PastWorkResult> {
  const res = await forward(`/orgs/${orgId}/company/past-work`, { method: "PUT", cookie, body: JSON.stringify({ work }) }, env, fetcher);
  const data = (await res.json().catch(() => ({}))) as { work?: PastWork[]; message?: string };
  if (res.ok) return { ok: true, work: data.work ?? [] };
  return { ok: false, error: data.message?.replace(/^[a-zA-Z0-9.]+: /, "") ?? "That did not work. Try again in a moment." };
}
