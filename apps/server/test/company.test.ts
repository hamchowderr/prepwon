/** Company profile: drafted from a recorded website through AIMock, edited, and used only once approved. */
import { describe, expect, it } from 'vitest';

import type { CompanyAction } from '../src/app.ts';
import { companyAgent, draftProfile, pickPages, type SiteReader } from '../src/company/profile.ts';
import { companyStore } from '../src/company/store.ts';
import { orgLibrary } from '../src/library.ts';
import { PUBLIC_URL, testServer, tick } from './helpers.ts';

const SITE = 'https://www.example-automation.test/';
const PAGES: Record<string, string> = {
  [SITE]: '# Example Automation Co\n\nWe build automations and AI systems for home service businesses. Our **Speed to Lead** system replies to every new web enquiry within five minutes.',
  [`${SITE}services`]: '## Missed-Call Text Back\n\nWhen you miss a call, the caller gets a text with your booking link.\n\n## Review Requests\n\nAfter each job, customers get a short text asking for a review.',
};

/** The recorded site: its page list and the text of each page. */
function recordedSite(read: string[] = []): SiteReader {
  return {
    map: async () => [`${SITE}services`, `${SITE}blog/our-team-party`, 'https://other.test/services', `${SITE}about`],
    scrape: async (url) => {
      read.push(url);
      if (!(url in PAGES)) throw new Error(`404 ${url}`);
      return { url, markdown: PAGES[url]! };
    },
  };
}

async function signIn(server: Awaited<ReturnType<typeof testServer>>, email: string) {
  const req = (path: string, body: unknown) =>
    new Request(`${PUBLIC_URL}${path}`, { method: 'POST', headers: { 'content-type': 'application/json', origin: PUBLIC_URL }, body: JSON.stringify(body) });
  await server.handlers.auth(req('/api/auth/email-otp/send-verification-otp', { email, type: 'sign-in' }));
  await tick();
  const code = server.sent.filter((s) => s.email === email).at(-1)!.code;
  const res = await server.handlers.auth(req('/api/auth/sign-in/email-otp', { email, otp: code }));
  const cookie = res.headers.get('set-cookie')!.split(';')[0]!;
  const session = (await (await server.handlers.auth(new Request(`${PUBLIC_URL}/api/auth/get-session`, { headers: { cookie } }))).json()) as { user: { id: string } };
  return { cookie, userId: session.user.id };
}

async function setup(draftCompany: ((website: string) => ReturnType<typeof draftProfile>) | null = (w) => draftProfile(companyAgent, recordedSite(), w), website: string | null = SITE) {
  const server = await testServer(draftCompany ? { draftCompany } : {});
  const org = await server.control.createOrg({ name: 'Example Automation Co', website });
  const owner = await signIn(server, 'owner@example-automation.test');
  const member = await signIn(server, 'rep@example-automation.test');
  await server.control.addMember(org.id, owner.userId, 'owner');
  await server.control.addMember(org.id, member.userId, 'member');
  const call = async (who: { cookie: string } | null, method: string, action?: CompanyAction, body?: unknown) => {
    const res = await server.handlers.company(
      new Request(`${PUBLIC_URL}/orgs/${org.id}/company${action ? `/${action}` : ''}`, {
        method,
        headers: { 'content-type': 'application/json', ...(who && { cookie: who.cookie }) },
        body: body === undefined ? undefined : JSON.stringify(body),
      }),
      org.id,
      action,
    );
    const text = await res.text();
    return { status: res.status, body: text ? JSON.parse(text) : null };
  };
  const db = await server.control.openOrgDb(org.id);
  return { server, org, owner, member, call, store: companyStore(db), lib: orgLibrary(db) };
}

describe('pickPages', () => {
  it('reads the homepage and up to five pages about what the company sells, on its own site', () => {
    const links = [`${SITE}services#top`, `${SITE}services`, `${SITE}blog/a`, 'https://example-automation.test/about', 'https://other.test/pricing', 'not a url'];
    expect(pickPages(SITE, links)).toEqual([SITE, `${SITE}services`, 'https://example-automation.test/about']);
    const many = Array.from({ length: 10 }, (_, i) => `${SITE}services/${i}`);
    expect(pickPages(SITE, many)).toHaveLength(6);
  });
});

describe('draftProfile', () => {
  it('keeps only services quoted from the page they cite, once each', async () => {
    const read: string[] = [];
    const draft = await draftProfile(companyAgent, recordedSite(read), SITE);
    expect(read.sort()).toEqual([SITE, `${SITE}about`, `${SITE}services`].sort());
    expect(draft.pages).toEqual([SITE, `${SITE}services`]);
    expect(draft.name).toBe('Example Automation Co');
    expect(draft.summary).toContain('home service businesses');
    expect(draft.services.map((s) => [s.name, s.lever, s.source])).toEqual([
      ['Speed to Lead', 'conv', SITE],
      ['Missed-Call Text Back', 'leads', `${SITE}services`],
      ['Review Requests', 'leads', `${SITE}services`],
    ]);
  });

  it('fails when no page can be read', async () => {
    const reader: SiteReader = { map: async () => { throw new Error('down'); }, scrape: async () => { throw new Error('down'); } };
    await expect(draftProfile(companyAgent, reader, SITE)).rejects.toThrow('No page of the website could be read');
  });
});

describe('company routes', () => {
  it('drafts from the org website, lets members read it, and uses nothing until an owner approves', async () => {
    const t = await setup();
    expect((await t.call(null, 'GET')).status).toBe(401);
    expect((await t.call(t.member, 'POST', 'draft', {})).status).toBe(403);
    expect((await t.call(t.member, 'GET')).body).toEqual({ website: null, draft: null, approved: null });
    expect((await t.call(t.owner, 'POST', 'approve')).status).toBe(404);

    const drafted = await t.call(t.owner, 'POST', 'draft', {});
    expect(drafted.status).toBe(201);
    expect(drafted.body.draft.services).toHaveLength(3);
    expect(drafted.body.approved).toBeNull();
    expect((await t.call(t.member, 'GET')).body.draft.summary).toContain('home service businesses');

    // A draft is never used: no approved profile, and the org sells nothing yet.
    expect(await t.store.approved()).toBeNull();
    expect(await t.lib.services()).toEqual([]);
  });

  it('takes an edit, then approves it into the org services without prices', async () => {
    const t = await setup();
    await t.lib.addService({ name: 'Review Requests', lever: 'leads', does: 'Our own wording.', price: 300 });
    await t.call(t.owner, 'POST', 'draft', {});

    const edit = {
      summary: 'We build automations for roofers.',
      audience: 'Roofing companies.',
      services: [
        { name: 'Speed to Lead', does: 'Replies to every new web enquiry within minutes.', lever: 'conv' },
        { name: 'Missed-Call Text Back', does: 'Texts back every missed caller.', lever: 'leads' },
        { name: 'Review Requests', does: 'Asks each customer for a review after the job.', lever: 'leads' },
        { name: 'CRM Clean-Up', does: 'Tidies the pipeline so every lead has a next step.', lever: 'margin' },
      ],
    };
    expect((await t.call(t.member, 'PUT', undefined, edit)).status).toBe(403);
    expect((await t.call(t.owner, 'PUT', undefined, { ...edit, summary: '' })).status).toBe(400);
    const edited = await t.call(t.owner, 'PUT', undefined, edit);
    expect(edited.status).toBe(200);
    expect(edited.body.draft.services.map((s: { source: string | null }) => s.source)).toEqual([SITE, null, `${SITE}services`, null]);

    const approved = await t.call(t.owner, 'POST', 'approve');
    expect(approved.status).toBe(200);
    expect(approved.body.approved).toEqual(approved.body.draft);
    expect(approved.body.approvedBy).toBe(t.owner.userId);
    expect((await t.lib.services()).map((s) => [s.name, s.lever, s.price])).toEqual([
      ['CRM Clean-Up', 'margin', null],
      ['Missed-Call Text Back', 'leads', null],
      ['Review Requests', 'leads', 300],
      ['Speed to Lead', 'conv', null],
    ]);

    // A new draft leaves the approved profile as it was until it is approved too.
    await t.call(t.owner, 'POST', 'draft', {});
    expect((await t.store.approved())?.summary).toBe('We build automations for roofers.');
    expect((await t.store.get())?.draft?.summary).toContain('home service businesses');
  });

  it('drafts from a website saved or given without https', async () => {
    const seen: string[] = [];
    const bare = await setup(async (w) => {
      seen.push(w);
      return draftProfile(companyAgent, recordedSite(), SITE);
    }, 'www.example-automation.test');
    expect((await bare.call(bare.owner, 'POST', 'draft', {})).status).toBe(201);
    expect((await bare.call(bare.owner, 'POST', 'draft', { website: 'Example-Automation.test/about' })).status).toBe(201);
    expect(seen).toEqual(['https://www.example-automation.test/', 'https://example-automation.test/about']);
  });

  it('answers 400 with no website, 502 when the site cannot be read, 503 when drafting is off', async () => {
    const noSite = await setup(undefined, null);
    expect((await noSite.call(noSite.owner, 'POST', 'draft', {})).status).toBe(400);
    expect((await noSite.call(noSite.owner, 'POST', 'draft', { website: 'ftp://x.test' })).status).toBe(400);

    const down = await setup(async () => {
      throw new Error('down');
    });
    const failed = await down.call(down.owner, 'POST', 'draft', {});
    expect(failed.status).toBe(502);
    expect(await down.store.get()).toBeNull();

    const off = await setup(null);
    expect((await off.call(off.owner, 'POST', 'draft', {})).status).toBe(503);
  });
});
