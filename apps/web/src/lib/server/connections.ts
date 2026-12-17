import { Composio } from "@composio/core";

/**
 * The Connections page. CRMs (GoHighLevel, HubSpot, Salesforce) connect
 * through Composio: "Connect" makes a Composio Connect Link for the
 * organisation's CRM user id (`<orgId>:crm`) and the person signs in on the
 * CRM's own page. The operator's Composio key and the auth config ids come
 * from the server's environment and never reach the page.
 */
export type CrmProvider = "gohighlevel" | "hubspot" | "salesforce";

export const CRM_PROVIDERS: { id: CrmProvider; env: string }[] = [
  { id: "gohighlevel", env: "COMPOSIO_AUTH_CONFIG_GOHIGHLEVEL" },
  { id: "hubspot", env: "COMPOSIO_AUTH_CONFIG_HUBSPOT" },
  { id: "salesforce", env: "COMPOSIO_AUTH_CONFIG_SALESFORCE" },
];

export function isCrmProvider(value: string): value is CrmProvider {
  return CRM_PROVIDERS.some((p) => p.id === value);
}

/** Composio's user id for an organisation's CRM connections. */
export function crmUserId(orgId: string): string {
  return `${orgId}:crm`;
}

/** The part of Composio's connected-accounts API this page uses. */
export interface ComposioAccounts {
  list(query: { userIds: string[]; authConfigIds: string[] }): Promise<{
    items: { id: string; status: string; authConfig: { id: string }; createdAt: string }[];
  }>;
  link(userId: string, authConfigId: string, options: { callbackUrl: string }): Promise<{ redirectUrl?: string | null }>;
  delete(id: string): Promise<unknown>;
}

type Env = Record<string, string | undefined>;

export interface ComposioSetup {
  accounts: ComposioAccounts | null;
  /** Auth config id per provider that this server has set up. */
  authConfigs: Partial<Record<CrmProvider, string>>;
}

export function composioFromEnv(env: Env = process.env, make?: (apiKey: string) => ComposioAccounts): ComposioSetup {
  const authConfigs: Partial<Record<CrmProvider, string>> = {};
  for (const p of CRM_PROVIDERS) {
    const id = env[p.env]?.trim();
    if (id) authConfigs[p.id] = id;
  }
  const apiKey = env.COMPOSIO_API_KEY?.trim();
  if (!apiKey) return { accounts: null, authConfigs };
  const accounts = make
    ? make(apiKey)
    : (new Composio({ apiKey, allowTracking: false }).connectedAccounts as unknown as ComposioAccounts);
  return { accounts, authConfigs };
}

export type CrmState =
  | { provider: CrmProvider; state: "unavailable" }
  | { provider: CrmProvider; state: "not-connected" }
  | { provider: CrmProvider; state: "connected" | "needs-attention"; accountId: string; since: string; status: string };

export interface CrmStates {
  states: CrmState[];
  /** Set when Composio could not be reached; states then show what is known. */
  error?: string;
}

const NEEDS_ATTENTION = new Set(["FAILED", "EXPIRED", "INACTIVE"]);

/** Each CRM's state for an organisation. A provider is unavailable until the server has its key and auth config. */
export async function crmStates(setup: ComposioSetup, orgId: string): Promise<CrmStates> {
  const available = CRM_PROVIDERS.filter((p) => setup.accounts && setup.authConfigs[p.id]);
  const unavailable = (provider: CrmProvider): CrmState => ({ provider, state: "unavailable" });
  if (!setup.accounts || available.length === 0) return { states: CRM_PROVIDERS.map((p) => unavailable(p.id)) };

  let items: Awaited<ReturnType<ComposioAccounts["list"]>>["items"] = [];
  let error: string | undefined;
  try {
    const ids = available.map((p) => setup.authConfigs[p.id]!);
    ({ items } = await setup.accounts.list({ userIds: [crmUserId(orgId)], authConfigIds: ids }));
  } catch {
    error = "Couldn't reach the connection service just now. Reload the page to try again.";
  }

  const states = CRM_PROVIDERS.map((p): CrmState => {
    const configId = setup.authConfigs[p.id];
    if (!setup.accounts || !configId) return unavailable(p.id);
    const mine = items.filter((a) => a.authConfig.id === configId && a.status !== "INITIATED");
    const active = mine.find((a) => a.status === "ACTIVE");
    const account = active ?? mine.find((a) => NEEDS_ATTENTION.has(a.status));
    if (!account) return { provider: p.id, state: "not-connected" };
    return {
      provider: p.id,
      state: active ? "connected" : "needs-attention",
      accountId: account.id,
      since: account.createdAt,
      status: account.status,
    };
  });
  return { states, error };
}

/** Starts a CRM sign-in: returns the Composio Connect Link to send the person to. */
export async function connectLink(setup: ComposioSetup, orgId: string, provider: CrmProvider, callbackUrl: string): Promise<string> {
  const configId = setup.authConfigs[provider];
  if (!setup.accounts || !configId) throw new Error("This connection is not set up on this server yet.");
  const request = await setup.accounts.link(crmUserId(orgId), configId, { callbackUrl });
  if (!request.redirectUrl) throw new Error("The connection service did not return a sign-in page.");
  return request.redirectUrl;
}

/** Disconnects one of the organisation's CRM accounts. Refuses an account that is not the organisation's. */
export async function disconnect(setup: ComposioSetup, orgId: string, provider: CrmProvider): Promise<void> {
  const configId = setup.authConfigs[provider];
  if (!setup.accounts || !configId) throw new Error("This connection is not set up on this server yet.");
  const { items } = await setup.accounts.list({ userIds: [crmUserId(orgId)], authConfigIds: [configId] });
  for (const account of items) await setup.accounts.delete(account.id);
}
