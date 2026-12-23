/** How an org's prospect pages look: saved by an owner, read from the website first, and sent with the page. */
import { describe, expect, it } from 'vitest';

import type { CompanyAction } from '../src/app.ts';
import { isPublicAddress } from '@prepwon/crm';
import { type BrandReader, fetchPicture, lookStore, MAX_LOGO_CHARS, readSiteLook, type SiteLook } from '../src/company/look.ts';
import { PUBLIC_URL, signIn, testServer } from './helpers.ts';

const PNG = 'data:image/png;base64,iVBORw0KGgo=';
const LOOK = { logo: { src: PNG, onDark: false, wide: true }, brand: '#1d4ed8', hot: '#facc15', contactName: 'Sam Reed', contactEmail: 'sam@example-automation.test' };

async function setup(readLook?: (website: string) => Promise<SiteLook>, website: string | null = 'example-automation.test') {
  const server = await testServer(readLook ? { readLook } : {});
  const org = await server.control.createOrg({ name: 'Example Automation Co', website });
  const owner = await signIn(server, 'owner@example-automation.test');
  const member = await signIn(server, 'rep@example-automation.test');
  await server.control.addMember(org.id, owner.userId, 'owner');
  await server.control.addMember(org.id, member.userId, 'member');
  const call = async (who: { cookie: string } | null, method: string, action: CompanyAction, body?: unknown) => {
    const res = await server.handlers.company(
      new Request(`${PUBLIC_URL}/orgs/${org.id}/company/look`, { method, headers: who ? { cookie: who.cookie } : {}, body: body === undefined ? undefined : JSON.stringify(body) }),
      org.id,
      action,
    );
    return { status: res.status, body: (await res.json()) as Record<string, unknown> };
  };
  return { owner, member, call, db: await server.control.openOrgDb(org.id) };
}

describe('the look of the prospect page', () => {
  it('is empty until an owner saves one, and a member can only read it', async () => {
    const { owner, member, call, db } = await setup();
    expect(await call(member, 'GET', 'look')).toEqual({ status: 200, body: { look: null } });
    expect((await call(member, 'PUT', 'look', LOOK)).status).toBe(403);
    expect((await call(null, 'GET', 'look')).status).toBe(401);
    expect(await call(owner, 'PUT', 'look', LOOK)).toEqual({ status: 200, body: { look: LOOK } });
    const plain = { logo: null, brand: '#0B5563', hot: '#ffb84d', contactName: null, contactEmail: null };
    await call(owner, 'PUT', 'look', plain);
    expect(await lookStore(db).get()).toEqual({ ...plain, brand: '#0b5563' });
    expect((await call(member, 'GET', 'look')).body).toEqual({ look: { ...plain, brand: '#0b5563' } });
  });

  it('refuses anything that is not a small picture, a colour or an email', async () => {
    const { owner, call } = await setup();
    const logo = (src: string) => ({ ...LOOK, logo: { ...LOOK.logo, src } });
    for (const bad of [
      logo('https://example.test/logo.png'),
      logo('data:image/svg+xml;base64,PHN2Zz4='),
      logo('data:text/html;base64,PGI+'),
      logo(`data:image/png;base64,${'A'.repeat(MAX_LOGO_CHARS)}`),
      { ...LOOK, brand: 'red;background:url(x)' },
      { ...LOOK, contactEmail: 'sam' },
      { ...LOOK, extra: 1 },
    ])
      expect((await call(owner, 'PUT', 'look', bad)).status).toBe(400);
  });

  it('offers what the website shows without saving it', async () => {
    const asked: string[] = [];
    const { owner, member, call, db } = await setup(async (website) => {
      asked.push(website);
      return { logo: PNG, brand: '#1d4ed8', hot: null };
    });
    expect((await call(member, 'POST', 'read-look')).status).toBe(403);
    expect(await call(owner, 'POST', 'read-look')).toEqual({ status: 200, body: { logo: PNG, brand: '#1d4ed8', hot: null } });
    expect(asked).toHaveLength(1);
    expect(new URL(asked[0]!).hostname).toBe('example-automation.test');
    expect(await lookStore(db).get()).toBeNull();
  });

  it('says so when the website cannot be read, is not set, or reading is off', async () => {
    const failing = await setup(async () => Promise.reject(new Error('timeout')));
    expect((await failing.call(failing.owner, 'POST', 'read-look')).status).toBe(502);
    const none = await setup(async () => ({ logo: null, brand: null, hot: null }), null);
    expect((await none.call(none.owner, 'POST', 'read-look')).status).toBe(400);
    const off = await setup();
    expect((await off.call(off.owner, 'POST', 'read-look')).status).toBe(503);
  });
});

describe('reading a website', () => {
  const reader = (branding: Awaited<ReturnType<BrandReader['branding']>>, picture: BrandReader['picture'] = async () => PNG): BrandReader => ({ branding: async () => branding, picture });

  it('takes the main colour, a second one that differs, and the logo', async () => {
    const asked: string[] = [];
    const found = await readSiteLook(
      reader({ logo: '/logo.svg', colors: { primary: '#FF6B35', accent: 'rgb(255, 107, 53)', secondary: '#004E89' } }, async (url) => (asked.push(url), PNG)),
      'https://example.test/',
    );
    expect(found).toEqual({ logo: PNG, brand: '#ff6b35', hot: '#004e89' });
    expect(asked).toEqual(['https://example.test/logo.svg']);
  });

  it('keeps an inline logo as it is, and the colours when the logo cannot be fetched', async () => {
    const svg = 'data:image/svg+xml;utf8,<svg/>';
    expect((await readSiteLook(reader({ logo: svg }), 'https://example.test/')).logo).toBe(svg);
    const broken = reader({ logo: 'https://example.test/x.png', colors: { primary: '#123456' } }, async () => Promise.reject(new Error('reset')));
    expect(await readSiteLook(broken, 'https://example.test/')).toEqual({ logo: null, brand: '#123456', hot: null });
    await expect(readSiteLook(reader(null), 'https://example.test/')).rejects.toThrow('no branding');
  });

  it('never fetches from inside our own network', async () => {
    for (const a of ['127.0.0.1', '10.1.2.3', '172.20.0.1', '192.168.1.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '::1', 'fd00::1', 'fe80::1', '::ffff:10.0.0.1', 'nope'])
      expect(isPublicAddress(a), a).toBe(false);
    for (const a of ['8.8.8.8', '172.32.0.1', '2606:4700::1111']) expect(isPublicAddress(a), a).toBe(true);
    for (const url of ['http://example.test/a.png', 'https://127.0.0.1/a.png', 'https://[::1]/a.png', 'file:///etc/passwd']) expect(await fetchPicture(url), url).toBeNull();
    await expect(fetchPicture('https://localhost/a.png')).rejects.toThrow('not a public address');
  });
});
