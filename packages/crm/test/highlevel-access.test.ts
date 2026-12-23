import { describe, expect, it } from 'vitest';

import { composioCrm, highLevelAccess, type HighLevelTools, installedSubAccounts } from '../src/index.ts';

const NORTH = { id: 'SubAccountNorth00001', name: 'North Office (Roofing, HVAC)' };
const SOUTH = { id: 'SubAccountSouth00002', name: 'South Office' };
const several = (subs: { id: string; name: string }[]) =>
  `This is a HighLevel agency connection. HighLevel Location tools work on one sub-account at a time. This agency has several installed sub-accounts: ${subs.map((s) => `${s.id} (${s.name})`).join(', ')}. Set the Agency Location ID field on this connected account to choose the sub-account to use.`;

type Result = { data: Record<string, unknown>; error: string | null; successful: boolean };

/** Composio's tools for a HighLevel agency: `plain` answers a call that names no sub-account. */
function fake(plain: Result | Error, tokenStatus = 201) {
  const executed: { slug: string; body: Parameters<HighLevelTools['execute']>[1] }[] = [];
  const proxied: Parameters<HighLevelTools['proxyExecute']>[0][] = [];
  const tools: HighLevelTools = {
    async execute(slug, body) {
      executed.push({ slug, body });
      const on = (body.customConnectionData as { val: { extra_token_data: { locationId: string } } } | undefined)?.val.extra_token_data.locationId;
      if (on) return { data: slug.endsWith('GET_LOCATION') ? { location: [NORTH, SOUTH].find((s) => s.id === on) } : {}, error: null, successful: true };
      if (plain instanceof Error) throw plain;
      return plain;
    },
    async proxyExecute(body) {
      proxied.push(body);
      if (body.endpoint.endsWith('/oauth/locationToken')) return { status: tokenStatus, data: tokenStatus < 400 ? { access_token: 'one-day' } : { message: 'no' } };
      return { status: 200, data: { location: { companyId: 'agency1' } } };
    },
  };
  return { tools, executed, proxied, check: (chosen: string | null = null) => highLevelAccess(tools, 'org1:crm', 'ca_1', chosen) };
}
const failed = (error: string): Result => ({ data: {}, error, successful: false });

describe('highLevelAccess', () => {
  it('works at once with one sub-account, and gives its name', async () => {
    const f = fake({ data: { location: { ...NORTH, companyId: 'agency1' } }, error: null, successful: true });
    expect(await f.check()).toMatchObject({ state: 'ready', subAccount: NORTH, choices: [] });
    expect(f.proxied).toEqual([]);
    expect(f.executed[0]!.body).toEqual({ userId: 'org1:crm', connectedAccountId: 'ca_1', arguments: {} });
  });

  it('asks for a choice with several, also when the saved one is gone', async () => {
    const f = fake(failed(several([NORTH, SOUTH])));
    expect(await f.check()).toEqual({ state: 'choose', choices: [NORTH, SOUTH] });
    expect(await f.check('SubAccountGone000003')).toEqual({ state: 'choose', choices: [NORTH, SOUTH] });
    expect(f.proxied).toEqual([]);
  });

  it('works on the chosen sub-account only', async () => {
    const f = fake(failed(several([NORTH, SOUTH])));
    const access = await f.check(SOUTH.id);
    expect(access).toMatchObject({ state: 'ready', subAccount: SOUTH, choices: [NORTH, SOUTH] });
    expect(f.proxied.map((p) => [p.method, new URL(p.endpoint).pathname, p.body])).toEqual([
      ['GET', `/locations/${SOUTH.id}`, undefined],
      ['POST', '/oauth/locationToken', { companyId: 'agency1', locationId: SOUTH.id }],
    ]);
    if (access.state !== 'ready') throw new Error('not ready');
    await composioCrm('gohighlevel', access.run).addNote('c1', { title: 'T', html: '<p>x</p>', kind: 'note' });
    expect(f.executed.at(-1)).toMatchObject({
      slug: 'HIGHLEVEL_LOCATION_CONTACTS_CREATE_NOTE',
      body: { userId: 'org1:crm', customConnectionData: { toolkitSlug: 'highlevel_location', val: { extra_token_data: { locationId: SOUTH.id } } } },
    });
  });

  it('says when the agency is not active, answered or thrown', async () => {
    expect(await fake(failed('Company is not active')).check()).toEqual({ state: 'inactive' });
    expect(await fake(new Error('Tool failed', { cause: new Error('Company is not active') })).check()).toEqual({ state: 'inactive' });
  });

  it('fails when nothing can be read or HighLevel refuses the sub-account', async () => {
    expect(await fake(failed('Something else')).check()).toEqual({ state: 'failed' });
    expect(await fake(new Error('network')).check()).toEqual({ state: 'failed' });
    expect(await fake(failed(several([NORTH, SOUTH])), 401).check(NORTH.id)).toEqual({ state: 'failed' });
  });
});

describe('installedSubAccounts', () => {
  it('keeps commas and brackets inside a name', () => {
    expect(installedSubAccounts(several([NORTH, { id: 'SubAccountEast000003', name: 'Dr. A. Set, Inc.' }]))).toEqual([NORTH, { id: 'SubAccountEast000003', name: 'Dr. A. Set, Inc.' }]);
    expect(installedSubAccounts('Company is not active')).toEqual([]);
  });
});
