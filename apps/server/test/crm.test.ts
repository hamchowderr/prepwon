/** Finding the org's connected CRM in Composio. */
import { FluentCrm, HighLevelCrm, HubSpotCrm, SalesforceCrm, sealAccess } from '@prepwon/crm';
import { fluentCrmStore, migrate, ORG_MIGRATIONS } from '@prepwon/db';
import { createClient } from '@libsql/client';
import { describe, expect, it } from 'vitest';

import { type ComposioAccounts, crmFromComposio, crmUserId, fluentCrmFor, newestCrm } from '../src/crm.ts';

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

describe('newestCrm', () => {
  const SECRET = 'server-secret';
  async function control(access: string | null) {
    const db = createClient({ url: ':memory:' });
    await migrate(db, ORG_MIGRATIONS);
    if (access) await fluentCrmStore(db, () => new Date('2026-12-10T00:00:00Z')).save('https://crm.example.com', access);
    return { openOrgDb: async () => db };
  }
  const hubspot = (createdAt: string) => crmFromComposio(fakeComposio([{ id: 'ca', status: 'ACTIVE', authConfig: { id: 'ac_hubspot' }, createdAt }]).composio, { hubspot: 'ac_hubspot' }, none);

  it("signs in to the company's own FluentCRM with what was saved for it", async () => {
    const asked: [string, string | null][] = [];
    const site: typeof fetch = async (url, init) => {
      asked.push([String(url), new Headers(init?.headers).get('authorization')]);
      return Response.json({ subscribers: { data: [] } });
    };
    const crm = await newestCrm(fluentCrmFor(await control(sealAccess('owner:pass', SECRET, 'org1')), SECRET, site), null)('org1');
    await crm!.findContact('a@b.test');
    expect(asked[0]![0]).toMatch('https://crm.example.com/wp-json/fluent-crm/v2/subscribers');
    expect(asked[0]![1]).toBe(`Basic ${Buffer.from('owner:pass').toString('base64')}`);
  });

  it('works on the one connected last, and on none without any', async () => {
    const fluent = fluentCrmFor(await control(sealAccess('owner:pass', SECRET, 'org1')), SECRET);
    expect(await newestCrm(fluent, hubspot('2026-12-01T00:00:00Z'))('org1')).toBeInstanceOf(FluentCrm);
    expect(await newestCrm(fluent, hubspot('2026-12-20T00:00:00Z'))('org1')).toBeInstanceOf(HubSpotCrm);
    const without = fluentCrmFor(await control(null), SECRET);
    expect(await newestCrm(without, hubspot('2026-12-01T00:00:00Z'))('org1')).toBeInstanceOf(HubSpotCrm);
    expect(await newestCrm(without, null)('org1')).toBeNull();
  });

  it("does not open another company's sign-in", async () => {
    await expect(newestCrm(fluentCrmFor(await control(sealAccess('owner:pass', SECRET, 'org2')), SECRET), null)('org1')).rejects.toThrow('does not open');
  });
});
