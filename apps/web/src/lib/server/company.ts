import type { Lever } from "@prepwon/domain";
import { apiBase, forward } from "./api";

type Env = Record<string, string | undefined>;

export type DraftService = { name: string; does: string; lever: Lever; source: string | null };
export type CompanyDraft = { website: string; name?: string; summary: string; audience: string; services: DraftService[] };
type Profile = { draft: CompanyDraft | null; approved: CompanyDraft | null; draftedAt?: string | null; approvedAt?: string | null };

export type CompanyEdit = { summary: string; audience: string; services: Omit<DraftService, "source">[] };
export type ReadResult = { draft: CompanyDraft } | { error: string };

const CANT_READ = "We couldn't read your website just now. Try again, or carry on and add your services in Playbooks.";
const CANT_SAVE = "That didn't save. Try again in a moment.";

/** True when this web app has an API server to read websites with. */
export const canReadWebsite = (env: Env = process.env) => apiBase(env) !== null;

/** A draft nobody has approved yet, or null: then the website is read again. */
export async function waitingDraft(orgId: string, cookie: string | null, env: Env = process.env, fetcher: typeof fetch = fetch): Promise<CompanyDraft | null> {
  const res = await forward(`/orgs/${orgId}/company`, { cookie }, env, fetcher);
  if (!res.ok) return null;
  const p = (await res.json()) as Profile;
  return p.draft && (!p.approvedAt || (p.draftedAt ?? "") > p.approvedAt) ? p.draft : null;
}

/** Reads the company's own website and drafts what it sells. Nothing uses the draft until it is approved. */
export async function readCompany(orgId: string, cookie: string | null, env: Env = process.env, fetcher: typeof fetch = fetch): Promise<ReadResult> {
  const res = await forward(`/orgs/${orgId}/company/draft`, { method: "POST", cookie, body: "{}" }, env, fetcher);
  const draft = res.ok ? ((await res.json()) as Profile).draft : null;
  return draft ? { draft } : { error: CANT_READ };
}

/** What was found on a website before the company is set up. `failed` also covers a server that cannot read websites. */
export type Research = { status: "reading" } | { status: "ready"; draft: CompanyDraft } | { status: "failed" };

/** Starts reading a company's website before setup, or with `start` off, asks how far it is. A website read lately answers at once. */
export async function researchCompany(website: string, cookie: string | null, start = true, env: Env = process.env, fetcher: typeof fetch = fetch): Promise<Research> {
  const res = start
    ? await forward("/company/research", { method: "POST", cookie, body: JSON.stringify({ website }) }, env, fetcher)
    : await forward(`/company/research?${new URLSearchParams({ website })}`, { cookie }, env, fetcher);
  if (!res.ok) return { status: "failed" };
  const { status, draft } = (await res.json()) as { status: string; draft: CompanyDraft | null };
  if (status === "ready" && draft) return { status, draft };
  return { status: status === "reading" ? "reading" : "failed" };
}

/** Gives a new company what was found on its website, in the words its owner confirmed. The services still wait for approval. */
export async function keepResearch(orgId: string, cookie: string | null, about: { summary: string; audience: string }, env: Env = process.env, fetcher: typeof fetch = fetch): Promise<void> {
  const res = await forward(`/orgs/${orgId}/company/draft`, { method: "POST", cookie, body: JSON.stringify({ found: true }) }, env, fetcher);
  const draft = res.ok ? ((await res.json()) as Profile).draft : null;
  if (draft) await forward(`/orgs/${orgId}/company`, { method: "PUT", cookie, body: JSON.stringify({ ...about, services: draft.services }) }, env, fetcher);
}

/** Saves the user's edit, then approves it: its services join the company's own, with no price. */
export async function approveCompany(orgId: string, cookie: string | null, edit: CompanyEdit, env: Env = process.env, fetcher: typeof fetch = fetch): Promise<string | null> {
  const saved = await forward(`/orgs/${orgId}/company`, { method: "PUT", cookie, body: JSON.stringify(edit) }, env, fetcher);
  if (!saved.ok) return CANT_SAVE;
  const approved = await forward(`/orgs/${orgId}/company/approve`, { method: "POST", cookie }, env, fetcher);
  return approved.ok ? null : CANT_SAVE;
}
