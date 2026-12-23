import { randomBytes } from "node:crypto";
import {
  acceptFluentCrm,
  approvalLink,
  FluentCrm,
  FluentCrmError,
  type FluentCrmProblem,
  openAccess,
  readFluentCrmSite,
  revokeFluentCrm,
  sealAccess,
} from "@prepwon/crm";
import type { fluentCrmStore } from "@prepwon/db";
import type { ConnectionState } from "./connections";

/**
 * A company's own FluentCRM. The owner types their site's address, approves
 * Prepwon on WordPress's own page, and comes back to /app/connections/fluentcrm
 * with an application password, which `finishFluentCrm` swaps and encrypts.
 */
export interface FluentCrmSetup {
  orgId: string;
  /** The signed-in owner: a return to someone else's browser is refused. */
  userId: string;
  secret: string;
  store: Pick<ReturnType<typeof fluentCrmStore>, "get" | "save" | "remove">;
  fetch: typeof fetch;
}

/** Holds what was asked for while the owner is on their own site; encrypted, so only this company's return can use it. */
export const FLUENTCRM_COOKIE = "pw_fluentcrm";
export const FLUENTCRM_BACK = "/app/connections/fluentcrm";
export const APPROVE_MINUTES = 15;

interface Asked {
  state: string;
  userId: string;
  home: string;
  /** Hosts the site may name itself by on the way back. */
  host: string;
  until: number;
}

/** Why a connection did not work, as the page words it. */
export type FluentCrmFailure = FluentCrmProblem | "declined" | "expired";

export async function startFluentCrm(setup: FluentCrmSetup, typed: string, baseURL: string, now = Date.now()): Promise<{ url: string; cookie: string }> {
  const site = await readFluentCrmSite(typed, setup.fetch);
  const state = randomBytes(24).toString("base64url");
  const asked: Asked = { state, userId: setup.userId, home: site.home, host: new URL(site.approve).host, until: now + APPROVE_MINUTES * 60_000 };
  return {
    url: approvalLink(site, `${baseURL}${FLUENTCRM_BACK}?state=${state}`),
    cookie: sealAccess(JSON.stringify(asked), setup.secret, setup.orgId),
  };
}

/** Finishes what `startFluentCrm` began. Null when it is connected, else why not. */
export async function finishFluentCrm(setup: FluentCrmSetup, params: URLSearchParams, cookie: string | undefined, now = Date.now()): Promise<FluentCrmFailure | null> {
  const opened = cookie ? openAccess(cookie, setup.secret, setup.orgId) : null;
  const asked = opened ? (JSON.parse(opened) as Asked) : null;
  // Without the exact request this browser started, nothing in the address is used.
  if (!asked || asked.state !== params.get("state") || asked.userId !== setup.userId || asked.until < now) return "expired";
  if (params.get("success") === "false") return "declined";
  const user = params.get("user_login");
  const password = params.get("password");
  const from = params.get("site_url") ?? "";
  if (!user || !password || !URL.canParse(from) || new URL(from).host !== asked.host) return "rejected";
  const before = await setup.store.get();
  try {
    const access = await acceptFluentCrm(asked.home, { user, password }, setup.fetch);
    await setup.store.save(asked.home, sealAccess(access, setup.secret, setup.orgId));
  } catch (error) {
    if (error instanceof FluentCrmError) return error.problem;
    throw error;
  }
  if (before) await revoke(setup, before);
  return null;
}

async function revoke(setup: FluentCrmSetup, saved: { site: string; access: string }): Promise<void> {
  const auth = openAccess(saved.access, setup.secret, setup.orgId);
  if (auth) await revokeFluentCrm(saved.site, auth, setup.fetch);
}

/** Removes the password from the company's site, where it still answers, and from Prepwon. */
export async function disconnectFluentCrm(setup: FluentCrmSetup): Promise<void> {
  const saved = await setup.store.get();
  if (!saved) return;
  await revoke(setup, saved);
  await setup.store.remove();
}

/** Its state, from a real read: only an answer makes it connected. */
export async function fluentCrmState(setup: Omit<FluentCrmSetup, "userId">): Promise<ConnectionState> {
  const saved = await setup.store.get();
  if (!saved) return { provider: "fluentcrm", state: "not-connected" };
  const auth = openAccess(saved.access, setup.secret, setup.orgId);
  const read = auth ? await new FluentCrm({ url: saved.site, auth, fetch: setup.fetch }).check() : "refused";
  const known = { provider: "fluentcrm", accountId: saved.site, since: saved.connectedAt, site: saved.site } as const;
  if (read === "ready") return { ...known, state: "connected", status: "ACTIVE" };
  return { ...known, state: "needs-attention", status: "EXPIRED", problem: read === "failed" ? "no-answer" : undefined };
}
