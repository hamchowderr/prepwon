import { Composio } from '@composio/core';
import { type ComposioCrmProvider, type ComposioTools, composioCrm, composioRunner, type Crm } from '@prepwon/crm';

/**
 * The org's connected CRM. The app's Connections page links it through a
 * Composio Connect Link under the user id `<orgId>:crm`; this finds that
 * account and works on it.
 */
export type CrmFor = (orgId: string) => Promise<Crm | null>;

/** Composio's user id for an organisation's CRM connections, the same one the Connections page uses. */
export const crmUserId = (orgId: string) => `${orgId}:crm`;

export interface ComposioAccounts {
  list(query: { userIds: string[]; authConfigIds: string[]; statuses: 'ACTIVE'[] }): Promise<{ items: { id: string; status: string; authConfig: { id: string } }[] }>;
}

export function crmFromComposio(composio: { connectedAccounts: ComposioAccounts; tools: ComposioTools }, authConfigs: Partial<Record<ComposioCrmProvider, string>>): CrmFor {
  const providers = Object.entries(authConfigs).filter((e): e is [ComposioCrmProvider, string] => !!e[1]);
  return async (orgId) => {
    if (!providers.length) return null;
    const userId = crmUserId(orgId);
    const { items } = await composio.connectedAccounts.list({ userIds: [userId], authConfigIds: providers.map(([, id]) => id), statuses: ['ACTIVE'] });
    for (const account of items) {
      const provider = providers.find(([, id]) => id === account.authConfig.id)?.[0];
      if (account.status === 'ACTIVE' && provider) return composioCrm(provider, composioRunner(composio.tools, userId, account.id));
    }
    return null;
  };
}

/** From COMPOSIO_API_KEY and the auth config ids the Connections page uses; null without a key. */
export function crmFromEnv(env: NodeJS.ProcessEnv): CrmFor | null {
  const apiKey = env.COMPOSIO_API_KEY?.trim();
  if (!apiKey) return null;
  const composio = new Composio({ apiKey, allowTracking: false });
  return crmFromComposio(composio as unknown as { connectedAccounts: ComposioAccounts; tools: ComposioTools }, {
    hubspot: env.COMPOSIO_AUTH_CONFIG_HUBSPOT?.trim(),
    gohighlevel: env.COMPOSIO_AUTH_CONFIG_GOHIGHLEVEL?.trim(),
    salesforce: env.COMPOSIO_AUTH_CONFIG_SALESFORCE?.trim(),
  });
}
