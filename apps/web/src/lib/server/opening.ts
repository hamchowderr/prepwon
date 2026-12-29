import type { OpeningKey, OwnOpening } from "@prepwon/domain";
import { apiBase, forward } from "./api";

type Env = Record<string, string | undefined>;
export type OpeningResult = { ok: true; lines: OwnOpening } | { ok: false; error: string };

/** The org's own first lines for a call, or null when the API server cannot say. */
export async function loadOpening(orgId: string, cookie: string | null, env: Env = process.env, fetcher: typeof fetch = fetch): Promise<OwnOpening | null> {
  if (!apiBase(env)) return null;
  const res = await forward(`/orgs/${orgId}/company/opening`, { cookie }, env, fetcher);
  return res.ok ? ((await res.json()) as { lines: OwnOpening }).lines : null;
}

export async function saveOpening(orgId: string, cookie: string | null, lines: Record<OpeningKey, string>, env: Env = process.env, fetcher: typeof fetch = fetch): Promise<OpeningResult> {
  const res = await forward(`/orgs/${orgId}/company/opening`, { method: "PUT", cookie, body: JSON.stringify({ lines }) }, env, fetcher);
  const data = (await res.json().catch(() => ({}))) as { lines?: OwnOpening; message?: string };
  if (res.ok) return { ok: true, lines: data.lines ?? {} };
  return { ok: false, error: data.message?.replace(/^[a-zA-Z.]+: /, "") ?? "That did not work. Try again in a moment." };
}
