import { describe, expect, it } from 'vitest';

import { approvalLink, FluentCrmError, isPublicUrl, openAccess, publicFetch, readFluentCrmSite, sealAccess, siteAddress } from '../src/index.ts';

const HOME = 'https://crm.example.com';
const index = (over: Record<string, unknown> = {}) => ({
  url: HOME,
  home: HOME,
  namespaces: ['wp/v2', 'fluent-crm/v2'],
  authentication: { 'application-passwords': { endpoints: { authorization: `${HOME}/wp-admin/authorize-application.php` } } },
  ...over,
});
const serving = (body: unknown, status = 200): typeof fetch => async () => Response.json(body, { status });
const problem = (typed: string, fetchImpl: typeof fetch) =>
  readFluentCrmSite(typed, fetchImpl).then(
    () => null,
    (e: FluentCrmError) => e.problem,
  );

describe('the site an owner typed', () => {
  it('takes an address however it was pasted, and nothing that is not a website', () => {
    for (const typed of ['crm.example.com', ' https://crm.example.com/ ', 'http://crm.example.com/wp-admin/index.php?page=x', 'crm.example.com/wp-login.php'])
      expect(siteAddress(typed), typed).toBe(HOME);
    expect(siteAddress('example.com/crm/wp-admin')).toBe('https://example.com/crm');
    expect(siteAddress('crm.example.com:8443')).toBe('https://crm.example.com:8443');
    for (const typed of ['', 'crm', 'localhost', 'ftp://crm.example.com', 'javascript:alert(1)', 'https://a:b@crm.example.com']) expect(siteAddress(typed), typed).toBeNull();
  });

  it('links to its own approval page', async () => {
    const site = await readFluentCrmSite('crm.example.com', serving(index()));
    expect(site).toEqual({ home: HOME, approve: `${HOME}/wp-admin/authorize-application.php` });
    const link = new URL(approvalLink(site, 'https://app.example.com/back?state=a&b=c'));
    expect(link.origin + link.pathname).toBe(site.approve);
    expect(link.searchParams.get('success_url')).toBe('https://app.example.com/back?state=a&b=c');
  });

  it('says what is wrong with one that cannot be connected', async () => {
    expect(await problem('nope', serving(index()))).toBe('address');
    expect(await problem(HOME, serving('not found', 404))).toBe('address');
    expect(await problem(HOME, serving({ hello: 'world' }))).toBe('address');
    expect(await problem(HOME, async () => Promise.reject(new Error('refused')))).toBe('address');
    expect(await problem(HOME, serving(index({ namespaces: ['wp/v2'] })))).toBe('no-fluentcrm');
    // WordPress sends [] when application passwords are off.
    expect(await problem(HOME, serving(index({ authentication: [] })))).toBe('passwords-off');
    const elsewhere = { 'application-passwords': { endpoints: { authorization: 'https://evil.example/sign-in' } } };
    expect(await problem(HOME, serving(index({ authentication: elsewhere })))).toBe('address');
  });
});

it('asks only public https addresses', async () => {
  for (const url of ['http://example.com/', 'https://127.0.0.1/', 'https://[::1]/', 'https://169.254.169.254/latest', 'file:///etc/passwd']) {
    expect(isPublicUrl(new URL(url)), url).toBe(false);
    await expect(publicFetch(url), url).rejects.toThrow('not a public https address');
  }
  await expect(publicFetch('https://localhost/')).rejects.toThrow('not a public address');
});

it('opens a saved sign-in only for the company it was saved for', () => {
  const sealed = sealAccess('owner:app-pass', 'secret', 'org1');
  expect(sealed).not.toContain('app-pass');
  expect(openAccess(sealed, 'secret', 'org1')).toBe('owner:app-pass');
  for (const [text, secret, org] of [[sealed, 'secret', 'org2'], [sealed, 'other', 'org1'], ['garbage', 'secret', 'org1']] as const) expect(openAccess(text, secret, org)).toBeNull();
});
