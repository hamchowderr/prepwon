import type { PageLook } from "@prepwon/domain";
import type { SiteLook } from "@/lib/page-look";
import { apiBase, forward } from "./api";

type Env = Record<string, string | undefined>;
export type LookResult<T> = { ok: true; value: T } | { ok: false; error: string };

/** The org's saved look (null inside when nothing is set), or null when the API server cannot say. */
export async function loadLook(orgId: string, cookie: string | null, env: Env = process.env, fetcher: typeof fetch = fetch): Promise<{ look: PageLook | null } | null> {
  if (!apiBase(env)) return null;
  const res = await forward(`/orgs/${orgId}/company/look`, { cookie }, env, fetcher);
  return res.ok ? ((await res.json()) as { look: PageLook | null }) : null;
}

/** The server's own message for a person, without the field name a bad value comes with. */
async function answer<T>(res: Response): Promise<LookResult<T>> {
  if (res.ok) return { ok: true, value: (await res.json()) as T };
  const { message } = (await res.json().catch(() => ({}))) as { message?: string };
  return { ok: false, error: message?.replace(/^[a-zA-Z.]+: /, "") ?? "That did not work. Try again in a moment." };
}

export async function saveLook(orgId: string, cookie: string | null, look: PageLook, env: Env = process.env, fetcher: typeof fetch = fetch): Promise<LookResult<{ look: PageLook }>> {
  return answer(await forward(`/orgs/${orgId}/company/look`, { method: "PUT", cookie, body: JSON.stringify(look) }, env, fetcher));
}

export async function readSiteLook(orgId: string, cookie: string | null, env: Env = process.env, fetcher: typeof fetch = fetch): Promise<LookResult<SiteLook>> {
  return answer(await forward(`/orgs/${orgId}/company/look/read`, { method: "POST", cookie }, env, fetcher));
}
