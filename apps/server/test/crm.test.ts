/** Finding the org's connected CRM in Composio. */
import { HighLevelCrm, HubSpotCrm, SalesforceCrm } from '@prepwon/crm';
import { describe, expect, it } from 'vitest';

import { type ComposioAccounts, crmFromComposio, crmUserId } from '../src/crm.ts';

function fakeComposio(items: { id: string; status: string; authConfig: { id: string } }[]) {
  const queries: unknown[] = [];
  const executed: unknown[] = [];
  const connectedAccounts: ComposioAccounts = {
    list: async (query) => {
      queries.push(query);
      return { items };
    },
  };
  const tools = {
    execute: async (slug: string, body: unknown) => {
      executed.push({ slug, body });
      return { data: { results: [] }, error: null, successful: true };
    },
  };
  return { composio: { connectedAccounts, tools }, queries, executed };
}

describe('crmFromComposio', () => {
  it("uses the org's active account under its CRM user id, by auth config", async () => {
    const f = fakeComposio([{ id: 'ca_hub', status: 'ACTIVE', authConfig: { id: 'ac_hubspot' } }]);
    const crm = await crmFromComposio(f.composio, { hubspot: 'ac_hubspot', gohighlevel: 'ac_ghl' })('org1');
    expect(crm).toBeInstanceOf(HubSpotCrm);
    expect(f.queries).toEqual([{ userIds: ['org1:crm'], authConfigIds: ['ac_hubspot', 'ac_ghl'], statuses: ['ACTIVE'] }]);
    await crm!.findContact('a@b.test');
    expect(f.executed[0]).toMatchObject({ body: { userId: 'org1:crm', connectedAccountId: 'ca_hub' } });

    const ghl = fakeComposio([{ id: 'ca_ghl', status: 'ACTIVE', authConfig: { id: 'ac_ghl' } }]);
    expect(await crmFromComposio(ghl.composio, { hubspot: 'ac_hubspot', gohighlevel: 'ac_ghl' })('org1')).toBeInstanceOf(HighLevelCrm);

    const sf = fakeComposio([{ id: 'ca_sf', status: 'ACTIVE', authConfig: { id: 'ac_sf' } }]);
    expect(await crmFromComposio(sf.composio, { hubspot: 'ac_hubspot', salesforce: 'ac_sf' })('org1')).toBeInstanceOf(SalesforceCrm);
    expect(sf.queries).toEqual([{ userIds: ['org1:crm'], authConfigIds: ['ac_hubspot', 'ac_sf'], statuses: ['ACTIVE'] }]);
  });

  it('finds nothing without a connected account or a set-up CRM', async () => {
    expect(await crmFromComposio(fakeComposio([]).composio, { hubspot: 'ac_hubspot' })('org1')).toBeNull();
    const none = fakeComposio([{ id: 'x', status: 'ACTIVE', authConfig: { id: 'ac_hubspot' } }]);
    expect(await crmFromComposio(none.composio, {})('org1')).toBeNull();
    expect(none.queries).toEqual([]);
    expect(crmUserId('o9')).toBe('o9:crm');
  });
});
