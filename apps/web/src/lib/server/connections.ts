import { Composio } from "@composio/core";
import { highLevelAccess, type HighLevelAccess, type HighLevelTools, type SubAccount } from "@prepwon/crm";

/**
 * The Connections page. CRMs (GoHighLevel, HubSpot, Salesforce) and payments
 * (Stripe) connect through Composio: "Connect" makes a Composio Connect Link for the
 * organisation's user id for that group (`<orgId>:crm`, `<orgId>:payments`) and the person signs in on the tool's own page. The
 * operator's Composio key and the auth config ids come from the server's
 * environment and never reach the page.
 */
export type CrmProvider = "gohighlevel" | "hubspot" | "salesforce";
export type PaymentProvider = "stripe";
/** Signed in to through Composio. */
export type ComposioProvider = CrmProvider | PaymentProvider;
/** FluentCRM is on the company's own site, so it connects there (fluentcrm.ts). */
export type Provider = ComposioProvider | "fluentcrm";
export type ConnectionGroup = "crm" | "payments";

export const CRM_PROVIDERS: { id: CrmProvider; env: string }[] = [
  { id: "gohighlevel", env: "COMPOSIO_AUTH_CONFIG_GOHIGHLEVEL" },
  { id: "hubspot", env: "COMPOSIO_AUTH_CONFIG_HUBSPOT" },
  { id: "salesforce", env: "COMPOSIO_AUTH_CONFIG_SALESFORCE" },
];

export const PAYMENT_PROVIDERS: { id: PaymentProvider; env: string }[] = [{ id: "stripe", env: "COMPOSIO_AUTH_CONFIG_STRIPE" }];

const GROUPS: Record<ConnectionGroup, { id: ComposioProvider; env: string }[]> = {
  crm: CRM_PROVIDERS,
  payments: PAYMENT_PROVIDERS,
};
const ALL_PROVIDERS = [...CRM_PROVIDERS, ...PAYMENT_PROVIDERS];

export function isCrmProvider(value: string): value is CrmProvider {
  return CRM_PROVIDERS.some((p) => p.id === value);
}

export function isProvider(value: string): value is ComposioProvider {
  return ALL_PROVIDERS.some((p) => p.id === value);
}

const groupOf = (provider: ComposioProvider): ConnectionGroup =>
  (Object.keys(GROUPS) as ConnectionGroup[]).find((g) => GROUPS[g].some((p) => p.id === provider))!;

/** Composio's user id for an organisation's CRM connections. */
export function crmUserId(orgId: string): string {
  return `${orgId}:crm`;
}

/** Composio's user id for an organisation's payment connections; the server makes pay links on it. */
export function paymentsUserId(orgId: string): string {
  return `${orgId}:payments`;
}

const USER_IDS: Record<ConnectionGroup, (orgId: string) => string> = {
  crm: crmUserId,
  payments: paymentsUserId,
};
const userIdFor = (group: ConnectionGroup, orgId: string) => USER_IDS[group](orgId);

/** The part of Composio's connected-accounts API this page uses. */
export interface ComposioAccounts {
  list(query: { userIds: string[]; authConfigIds: string[] }): Promise<{
    items: { id: string; status: string; authConfig: { id: string }; createdAt: string }[];
  }>;
  link(userId: string, authConfigId: string, options: { callbackUrl: string; allowMultiple?: boolean }): Promise<{ redirectUrl?: string | null }>;
  delete(id: string): Promise<unknown>;
  completeAuth(params: { userId: string; sessionUri: string }): Promise<unknown>;
}

type Env = Record<string, string | undefined>;

export interface ComposioSetup {
  accounts: ComposioAccounts | null;
  /** Runs GoHighLevel's check; set with `accounts`. */
  tools?: HighLevelTools;
  /** Auth config id per provider that this server has set up. */
  authConfigs: Partial<Record<ComposioProvider, string>>;
}

export function composioFromEnv(env: Env = process.env, make?: (apiKey: string) => ComposioAccounts): ComposioSetup {
  const authConfigs: Partial<Record<ComposioProvider, string>> = {};
  for (const p of ALL_PROVIDERS) {
    const id = env[p.env]?.trim();
    if (id) authConfigs[p.id] = id;
  }
  const apiKey = env.COMPOSIO_API_KEY?.trim();
  if (!apiKey) return { accounts: null, authConfigs };
  if (make) return { accounts: make(apiKey), authConfigs };
  const composio = new Composio({ apiKey, allowTracking: false });
  return { accounts: composio.connectedAccounts as unknown as ComposioAccounts, tools: composio.tools as unknown as HighLevelTools, authConfigs };
}

export type ConnectionState<P extends Provider = Provider> =
  | { provider: P; state: "unavailable" }
  | { provider: P; state: "not-connected" }
  | {
      provider: P;
      state: "connected" | "needs-attention";
      accountId: string;
      since: string;
      status: string;
      /** Why a finished sign-in can't be used: several sub-accounts and none picked, an agency GoHighLevel calls inactive, a read that failed, or a FluentCRM site that did not answer. */
      problem?: "choose" | "inactive" | "failed" | "no-answer";
      /** The company's own site FluentCRM is on. */
      site?: string;
      /** The GoHighLevel sub-account it works on, and every one it could when there are several. */
      subAccount?: SubAccount;
      choices?: SubAccount[];
    };
export type CrmState = ConnectionState<CrmProvider>;

export interface ConnectionStates<P extends Provider = Provider> {
  states: ConnectionState<P>[];
  /** Set when Composio could not be reached; states then show what is known. */
  error?: string;
}

const NEEDS_ATTENTION = new Set(["FAILED", "EXPIRED", "INACTIVE", "REVOKED"]);

export type CrmStates = ConnectionStates<CrmProvider>;

/** Each CRM's state for an organisation. A provider is unavailable until the server has its key and auth config. */
export function crmStates(setup: ComposioSetup, orgId: string): Promise<CrmStates> {
  return connectionStates(setup, orgId, "crm") as Promise<CrmStates>;
}

/** Each provider's state in one group for an organisation. */
export async function connectionStates(setup: ComposioSetup, orgId: string, group: ConnectionGroup): Promise<ConnectionStates> {
  const providers = GROUPS[group];
  const available = providers.filter((p) => setup.accounts && setup.authConfigs[p.id]);
  const unavailable = (provider: Provider): ConnectionState => ({ provider, state: "unavailable" });
  if (!setup.accounts || available.length === 0) return { states: providers.map((p) => unavailable(p.id)) };

  let items: Awaited<ReturnType<ComposioAccounts["list"]>>["items"] = [];
  let error: string | undefined;
  try {
    const ids = available.map((p) => setup.authConfigs[p.id]!);
    ({ items } = await setup.accounts.list({ userIds: [userIdFor(group, orgId)], authConfigIds: ids }));
  } catch {
    error = "Couldn't reach the connection service just now. Reload the page to try again.";
  }

  const states = providers.map((p): ConnectionState => {
    const configId = setup.authConfigs[p.id];
    if (!setup.accounts || !configId) return unavailable(p.id);
    const mine = items
      .filter((a) => a.authConfig.id === configId && a.status !== "INITIATED")
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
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

/** How long the page waits for GoHighLevel before saying it didn't answer. */
const CHECK_MS = 12_000;

/** Reads GoHighLevel for real when it is signed in: only an answer makes it connected. `chosen` gives the owner's saved sub-account. */
export async function checkHighLevel(
  setup: ComposioSetup,
  orgId: string,
  states: CrmState[],
  chosen: (accountId: string) => Promise<string | null>,
  waitMs = CHECK_MS,
): Promise<CrmState[]> {
  const { tools } = setup;
  return Promise.all(
    states.map(async (s): Promise<CrmState> => {
      if (s.provider !== "gohighlevel" || s.state !== "connected" || !tools) return s;
      let timer: ReturnType<typeof setTimeout> | undefined;
      const late = new Promise<HighLevelAccess>((resolve) => {
        timer = setTimeout(() => resolve({ state: "failed" }), waitMs);
      });
      const access = await Promise.race([highLevelAccess(tools, crmUserId(orgId), s.accountId, await chosen(s.accountId)), late]).finally(() => clearTimeout(timer));
      if (access.state === "ready") return { ...s, subAccount: access.subAccount, choices: access.choices };
      return { ...s, state: "needs-attention", problem: access.state, choices: access.state === "choose" ? access.choices : [] };
    }),
  );
}

/** Starts a sign-in: returns the Composio Connect Link to send the person to. */
export async function connectLink(setup: ComposioSetup, orgId: string, provider: ComposioProvider, callbackUrl: string): Promise<string> {
  const configId = setup.authConfigs[provider];
  if (!setup.accounts || !configId) throw new Error("This connection is not set up on this server yet.");
  const request = await setup.accounts.link(userIdFor(groupOf(provider), orgId), configId, {
    callbackUrl,
    // An agency that turned inactive still holds a finished sign-in; Reconnect adds the new one beside it.
    ...(provider === "gohighlevel" ? { allowMultiple: true } : {}),
  });
  if (!request.redirectUrl) throw new Error("The connection service did not return a sign-in page.");
  return request.redirectUrl;
}

/** Remembers in the owner's own browser which tool they went to sign in to. */
export const CONNECT_COOKIE = "pw_connect";
export const CONNECT_MINUTES = 15;

/**
 * Finishes a sign-in Composio is holding: it sends the person here with a one-time session, and makes the
 * connection active only once this confirms who came back. `started` is the tool this browser set out for;
 * without it the sign-in was started somewhere else and stays unfinished.
 */
export async function finishLink(setup: ComposioSetup, orgId: string, started: string | undefined, sessionUri: string | null): Promise<ComposioProvider | null> {
  if (!setup.accounts || !sessionUri || !started || !isProvider(started)) return null;
  await setup.accounts.completeAuth({ userId: userIdFor(groupOf(started), orgId), sessionUri });
  return started;
}

/** Disconnects one of the organisation's accounts for a tool. Touches only the organisation's own accounts. */
export async function disconnect(setup: ComposioSetup, orgId: string, provider: ComposioProvider): Promise<void> {
  const configId = setup.authConfigs[provider];
  if (!setup.accounts || !configId) throw new Error("This connection is not set up on this server yet.");
  const { items } = await setup.accounts.list({ userIds: [userIdFor(groupOf(provider), orgId)], authConfigIds: [configId] });
  for (const account of items) await setup.accounts.delete(account.id);
}
