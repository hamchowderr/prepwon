/** A company's website is read once, ahead of setup, and its answer becomes the new company's draft. */
import { describe, expect, it } from 'vitest';

import type { CompanyDraft } from '../src/company/profile.ts';
import { READS_PER_DAY } from '../src/company/read-limit.ts';
import { companyResearch, FRESH_MS, STUCK_MS } from '../src/company/research.ts';
import { PUBLIC_URL, signIn, testServer, tick } from './helpers.ts';

const SITE = 'https://agency.test/';
const draftOf = (website: string): CompanyDraft => ({ website, name: 'Agency', summary: 'S', audience: 'A', services: [], pages: [website] });
const settled = async (get: () => Promise<{ status: string }>) => {
  while ((await get()).status === 'reading') await tick();
  return get();
};

describe('companyResearch', () => {
  it('reads a website once however often it is asked for, and again once it is old', async () => {
    const { control } = await testServer();
    let at = Date.now();
    const read: string[] = [];
    const research = companyResearch(control.client, async (w) => (read.push(w), draftOf(w)), () => new Date(at));
    expect(await research.get(SITE)).toEqual({ status: 'none', draft: null });
    expect((await Promise.all([research.start(SITE), research.start(SITE)])).map((r) => r.status)).not.toContain('none');
    expect(await settled(() => research.get(SITE))).toEqual({ status: 'ready', draft: draftOf(SITE) });
    expect((await research.start(SITE)).status).toBe('ready');
    expect(read).toHaveLength(1);
    at += FRESH_MS + 1;
    await research.start(SITE);
    expect((await settled(() => research.get(SITE))).status).toBe('ready');
    expect(read).toHaveLength(2);
  });

  it('says a read failed or was cut short, and starts it again when asked', async () => {
    const { control } = await testServer();
    let at = Date.now();
    let answer: () => Promise<CompanyDraft> = async () => { throw new Error('down'); };
    const research = companyResearch(control.client, () => answer(), () => new Date(at));
    await research.start(SITE);
    expect(await settled(() => research.get(SITE))).toEqual({ status: 'failed', draft: null });

    answer = () => new Promise(() => {});
    at += 1;
    expect((await research.start(SITE)).status).toBe('reading');
    at += STUCK_MS + 1;
    expect((await research.get(SITE)).status).toBe('failed');
    answer = async () => draftOf(SITE);
    await research.start(SITE);
    expect((await settled(() => research.get(SITE))).status).toBe('ready');
  });
});

describe('company research routes', () => {
  it('reads for anyone signed in, then gives a new company what was found without reading again', async () => {
    let reads = 0;
    const server = await testServer({ draftCompany: async (w) => (reads++, draftOf(w)) });
    const { cookie, userId } = await signIn(server, 'owner@agency.test');
    const ask = (path: string, body?: unknown, signedIn = true) =>
      new Request(`${PUBLIC_URL}${path}`, { method: body ? 'POST' : 'GET', headers: signedIn ? { cookie } : {}, body: body ? JSON.stringify(body) : undefined });
    const research = async (request: Request) => server.handlers.companyResearch(request);

    expect((await research(ask('/company/research', { website: 'agency.test' }, false))).status).toBe(401);
    expect((await research(ask('/company/research', { website: 'nope' }))).status).toBe(400);
    expect((await research(ask('/company/research'))).status).toBe(400);
    expect((await research(ask('/company/research', { website: 'agency.test' }))).status).toBe(202);
    const get = async () => (await (await research(ask('/company/research?website=agency.test'))).json()) as { status: string };
    expect(await settled(get)).toEqual({ status: 'ready', draft: draftOf(SITE) });

    const found = async (website: string) => {
      const org = await server.control.createOrg({ name: 'Agency', website });
      await server.control.addMember(org.id, userId, 'owner');
      return server.handlers.company(ask(`/orgs/${org.id}/company/draft`, { found: true }), org.id, 'draft');
    };
    const kept = await found('agency.test');
    expect(kept.status).toBe(201);
    expect(((await kept.json()) as { draft: CompanyDraft }).draft).toEqual(draftOf(SITE));
    expect((await found('other.test')).status).toBe(404);
    expect(reads).toBe(1);
  });

  it('stops one person at the daily limit, not for a website already read, and not anyone else', async () => {
    let reads = 0;
    const server = await testServer({ draftCompany: async (w) => (reads++, draftOf(w)) });
    const one = await signIn(server, 'one@agency.test');
    const two = await signIn(server, 'two@agency.test');
    const read = async (website: string, { cookie } = one) =>
      (await server.handlers.companyResearch(new Request(`${PUBLIC_URL}/company/research`, { method: 'POST', headers: { cookie }, body: JSON.stringify({ website }) }))).status;

    for (let i = 0; i < READS_PER_DAY; i++) expect(await read(`site${i}.test`)).toBe(202);
    expect(await read('one-more.test')).toBe(429);
    expect(reads).toBe(READS_PER_DAY);
    expect(await read('site0.test')).toBe(202);
    expect(await read('one-more.test', two)).toBe(202);

    // The same count covers reading for a company that is set up.
    const org = await server.control.createOrg({ name: 'Agency', website: 'agency.test' });
    await server.control.addMember(org.id, one.userId, 'owner');
    const draft = await server.handlers.company(new Request(`${PUBLIC_URL}/orgs/${org.id}/company/draft`, { method: 'POST', headers: { cookie: one.cookie }, body: '{}' }), org.id, 'draft');
    expect(draft.status).toBe(429);
  });

  it('answers 503 when the server cannot read websites', async () => {
    const server = await testServer();
    const { cookie } = await signIn(server, 'owner@agency.test');
    expect((await server.handlers.companyResearch(new Request(`${PUBLIC_URL}/company/research?website=agency.test`, { headers: { cookie } }))).status).toBe(503);
  });
});
