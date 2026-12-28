import type { AuditFee } from "@prepwon/domain";
import { apiBase, forward } from "./api";

type Env = Record<string, string | undefined>;
export type FeeResult = { ok: true; fee: AuditFee | null } | { ok: false; error: string };

/** What the org charges for an audit (null inside when it charges nothing), or null when the API server cannot say. */
export async function loadAuditFee(orgId: string, cookie: string | null, env: Env = process.env, fetcher: typeof fetch = fetch): Promise<{ fee: AuditFee | null } | null> {
  if (!apiBase(env)) return null;
  const res = await forward(`/orgs/${orgId}/company/audit-fee`, { cookie }, env, fetcher);
  return res.ok ? ((await res.json()) as { fee: AuditFee | null }) : null;
}

export async function saveAuditFee(orgId: string, cookie: string | null, fee: AuditFee | null, env: Env = process.env, fetcher: typeof fetch = fetch): Promise<FeeResult> {
  const res = await forward(`/orgs/${orgId}/company/audit-fee`, { method: "PUT", cookie, body: JSON.stringify({ fee }) }, env, fetcher);
  const data = (await res.json().catch(() => ({}))) as { fee?: AuditFee | null; message?: string };
  if (res.ok) return { ok: true, fee: data.fee ?? null };
  return { ok: false, error: data.message?.replace(/^[a-zA-Z.]+: /, "") ?? "That did not work. Try again in a moment." };
}
