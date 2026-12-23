/** Finding the org's connected CRM in Composio. */
import { HighLevelCrm, HubSpotCrm, SalesforceCrm } from '@prepwon/crm';
import { describe, expect, it } from 'vitest';

import { type ComposioAccounts, crmFromComposio, crmUserId } from '../src/crm.ts';

const none = async () => null;
const NORTH = 'SubAccountNorth00001';
const SOUTH = 'SubAccountSouth00002';

function fakeComposio(accounts: { id: string; status: string; authConfig: { id: string }; createdAt?: string }[], several = false) {
  const items = accounts.map((a) => ({ createdAt: '2026-12-01T00:00:00Z', ...a }));
  const queries: unknown[] = [];
  const executed: unknown[] = [];
  const connectedAccounts: ComposioAccounts = {
    list: async (query) => {
      queries.push(query);
      return { items };
    },
  };
  const tools = {
    execute: async (slug: string, body: { customConnectionData?: unknown }) => {
      executed.push({ slug, body });
      if (slug === 'HIGHLEVEL_LOCATION_LOCATIONS_GET_LOCATION') {
        const on = (body.customConnectionData as { val: { extra_token_data: { locationId: string } } } | undefined)?.val.extra_token_data.locationId;
        if (several && !on) return { data: {}, error: `This agency has several installed sub-accounts: ${NORTH} (North), ${SOUTH} (South). Set the Agency Location ID field.`, successful: false };
        return { data: { location: { id: on ?? NORTH, name: 'x' } }, error: null, successful: true };
      }
      return { data: { results: [] }, error: null, successful: true };
    },
    proxyExecute: async ({ endpoint }: { endpoint: string }) => ({ status: 200, data: endpoint.endsWith('/locationToken') ? { access_token: 't' } : { location: { companyId: 'a' } } }),
  };
  return { composio: { connectedAccounts, tools }, queries, executed };
}

describe('crmFromComposio', () => {
  it("uses the org's active account under its CRM user id, by auth config", async () => {
    const f = fakeComposio([{ id: 'ca_hub', status: 'ACTIVE', authConfig: { id: 'ac_hubspot' } }]);
    const crm = await crmFromComposio(f.composio, { hubspot: 'ac_hubspot', gohighlevel: 'ac_ghl' }, none)('org1');
    expect(crm).toBeInstanceOf(HubSpotCrm);
    expect(f.queries).toEqual([{ userIds: ['org1:crm'], authConfigIds: ['ac_hubspot', 'ac_ghl'], statuses: ['ACTIVE'] }]);
    await crm!.findContact('a@b.test');
    expect(f.executed[0]).toMatchObject({ body: { userId: 'org1:crm', connectedAccountId: 'ca_hub' } });

    const ghl = fakeComposio([{ id: 'ca_ghl', status: 'ACTIVE', authConfig: { id: 'ac_ghl' } }]);
    expect(await crmFromComposio(ghl.composio, { hubspot: 'ac_hubspot', gohighlevel: 'ac_ghl' }, none)('org1')).toBeInstanceOf(HighLevelCrm);

    const sf = fakeComposio([{ id: 'ca_sf', status: 'ACTIVE', authConfig: { id: 'ac_sf' } }]);
    expect(await crmFromComposio(sf.composio, { hubspot: 'ac_hubspot', salesforce: 'ac_sf' }, none)('org1')).toBeInstanceOf(SalesforceCrm);
    expect(sf.queries).toEqual([{ userIds: ['org1:crm'], authConfigIds: ['ac_hubspot', 'ac_sf'], statuses: ['ACTIVE'] }]);
  });

  it('finds nothing without a connected account or a set-up CRM', async () => {
    expect(await crmFromComposio(fakeComposio([]).composio, { hubspot: 'ac_hubspot' }, none)('org1')).toBeNull();
    const unset = fakeComposio([{ id: 'x', status: 'ACTIVE', authConfig: { id: 'ac_hubspot' } }]);
    expect(await crmFromComposio(unset.composio, {}, none)('org1')).toBeNull();
    expect(unset.queries).toEqual([]);
    expect(crmUserId('o9')).toBe('o9:crm');
  });

  it('works on the GoHighLevel sub-account the owner picked for the newest connection', async () => {
    const f = fakeComposio(
      [
        { id: 'ca_old', status: 'ACTIVE', authConfig: { id: 'ac_ghl' } },
        { id: 'ca_new', status: 'ACTIVE', authConfig: { id: 'ac_ghl' }, createdAt: '2026-12-20T00:00:00Z' },
      ],
      true,
    );
    const asked: unknown[] = [];
    const crm = await crmFromComposio(f.composio, { gohighlevel: 'ac_ghl' }, async (...a) => (asked.push(a), SOUTH))('org1');
    expect(asked).toEqual([['org1', 'ca_new']]);
    await crm!.findContact('a@b.test');
    expect(f.executed.at(-1)).toMatchObject({ body: { customConnectionData: { val: { extra_token_data: { locationId: SOUTH } } } } });
  });

  it('writes nothing while several sub-accounts wait for a choice', async () => {
    const f = fakeComposio([{ id: 'ca_ghl', status: 'ACTIVE', authConfig: { id: 'ac_ghl' } }], true);
    await expect(crmFromComposio(f.composio, { gohighlevel: 'ac_ghl' }, none)('org1')).rejects.toThrow('not usable (choose)');
  });
});
