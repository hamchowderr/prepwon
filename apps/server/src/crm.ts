import { Composio } from '@composio/core';
import { type ComposioCrmProvider, composioCrm, composioRunner, type Crm, FluentCrm, highLevelAccess, type HighLevelTools, openAccess, publicFetch } from '@prepwon/crm';
import { type ControlDb, fluentCrmStore, subAccountStore } from '@prepwon/db';

/**
 * The org's connected CRM. The app's Connections page links most of them
 * through a Composio Connect Link under the user id `<orgId>:crm`, and
 * FluentCRM on the company's own site; this finds the newest and works on it.
 */
export type CrmFor = (orgId: string) => Promise<Crm | null>;

/** Composio's user id for an organisation's CRM connections, the same one the Connections page uses. */
export const crmUserId = (orgId: string) => `${orgId}:crm`;

export interface ComposioAccounts {
  list(query: { userIds: string[]; authConfigIds: string[]; statuses: 'ACTIVE'[] }): Promise<{ items: { id: string; status: string; authConfig: { id: string }; createdAt: string }[] }>;
}

/** The sub-account an owner picked for a GoHighLevel connection, null when none was picked. */
export type ChosenSubAccount = (orgId: string, accountId: string) => Promise<string | null>;

/** The org's own FluentCRM and when it was connected, null when there is none. */
export type OwnFluentCrm = (orgId: string) => Promise<{ connectedAt: string; crm: Crm } | null>;

export function fluentCrmFor(control: Pick<ControlDb, 'openOrgDb'>, secret: string, fetchImpl: typeof fetch = publicFetch): OwnFluentCrm {
  return async (orgId) => {
    const saved = await fluentCrmStore(await control.openOrgDb(orgId)).get();
    if (!saved) return null;
    const auth = openAccess(saved.access, secret, orgId);
    if (!auth) throw new Error('FluentCRM is connected but its saved sign-in does not open');
    return { connectedAt: saved.connectedAt, crm: new FluentCrm({ url: saved.site, auth, fetch: fetchImpl }) };
  };
}

/** The CRM connected last, when a company has FluentCRM and another. */
export function newestCrm(fluent: OwnFluentCrm, composio: CrmFromComposio | null): CrmFor {
  return async (orgId) => {
    const own = await fluent(orgId);
    return (await composio?.(orgId, own?.connectedAt)) ?? own?.crm ?? null;
  };
}

/** The org's CRM in Composio; with `after`, only one connected later than that. */
export type CrmFromComposio = (orgId: string, after?: string) => Promise<Crm | null>;

export function crmFromComposio(
  composio: { connectedAccounts: ComposioAccounts; tools: HighLevelTools },
  authConfigs: Partial<Record<ComposioCrmProvider, string>>,
  chosen: ChosenSubAccount,
): CrmFromComposio {
  const providers = Object.entries(authConfigs).filter((e): e is [ComposioCrmProvider, string] => !!e[1]);
  return async (orgId, after = '') => {
    if (!providers.length) return null;
    const userId = crmUserId(orgId);
    const { items } = await composio.connectedAccounts.list({ userIds: [userId], authConfigIds: providers.map(([, id]) => id), statuses: ['ACTIVE'] });
    // The newest connection counts, the same one the Connections page shows.
    for (const account of [...items].sort((a, b) => b.createdAt.localeCompare(a.createdAt))) {
      const provider = providers.find(([, id]) => id === account.authConfig.id)?.[0];
      if (account.status !== 'ACTIVE' || !provider || account.createdAt <= after) continue;
      if (provider !== 'gohighlevel') return composioCrm(provider, composioRunner(composio.tools, userId, account.id));
      const access = await highLevelAccess(composio.tools, userId, account.id, await chosen(orgId, account.id));
      if (access.state === 'ready') return composioCrm(provider, access.run);
      throw new Error(`GoHighLevel is connected but not usable (${access.state})`);
    }
    return null;
  };
}

/** FluentCRM needs only the server's own secret; the others need COMPOSIO_API_KEY and the auth config ids the Connections page uses. */
export function crmFromEnv(env: NodeJS.ProcessEnv, control: Pick<ControlDb, 'openOrgDb'>, secret: string): CrmFor {
  return newestCrm(fluentCrmFor(control, secret), composioFromEnv(env, control));
}

function composioFromEnv(env: NodeJS.ProcessEnv, control: Pick<ControlDb, 'openOrgDb'>): CrmFromComposio | null {
  const apiKey = env.COMPOSIO_API_KEY?.trim();
  if (!apiKey) return null;
  const composio = new Composio({ apiKey, allowTracking: false });
  return crmFromComposio(
    composio as unknown as { connectedAccounts: ComposioAccounts; tools: HighLevelTools },
    {
      hubspot: env.COMPOSIO_AUTH_CONFIG_HUBSPOT?.trim(),
      gohighlevel: env.COMPOSIO_AUTH_CONFIG_GOHIGHLEVEL?.trim(),
      salesforce: env.COMPOSIO_AUTH_CONFIG_SALESFORCE?.trim(),
    },
    async (orgId, accountId) => subAccountStore(await control.openOrgDb(orgId)).get(accountId),
  );
}
