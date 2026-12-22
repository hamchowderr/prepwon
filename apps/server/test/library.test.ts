/** The playbook and service routes, signed in through the real sign-in, on temp databases. */
import { liftGain, PLAYBOOK_TEMPLATES, SERVICE_TEMPLATES } from '@prepwon/domain';
import { describe, expect, it } from 'vitest';

import type { LibraryKind } from '../src/app.ts';
import { libraryFinder, type OrgPlaybook, type OrgService } from '../src/library.ts';
import { buildReport } from '../src/report/build.ts';
import { PUBLIC_URL, testServer, tick } from './helpers.ts';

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

async function setup() {
  const server = await testServer();
  const org = await server.control.createOrg({ name: 'Acme Automation' });
  const owner = await signIn(server, 'owner@acme.test');
  const member = await signIn(server, 'rep@acme.test');
  const stranger = await signIn(server, 'other@else.test');
  await server.control.addMember(org.id, owner.userId, 'owner');
  await server.control.addMember(org.id, member.userId, 'member');
  const call = async (who: { cookie: string } | null, method: string, kind: LibraryKind, body?: unknown, itemId?: string, orgId = org.id) => {
    const res = await server.handlers.library(
      new Request(`${PUBLIC_URL}/orgs/${orgId}/${kind}${itemId ? `/${itemId}` : ''}`, {
        method,
        headers: { 'content-type': 'application/json', ...(who && { cookie: who.cookie }) },
        body: body === undefined ? undefined : JSON.stringify(body),
      }),
      orgId,
      kind,
      itemId,
    );
    const text = await res.text();
    return { status: res.status, body: text ? JSON.parse(text) : null };
  };
  return { server, org, owner, member, stranger, call };
}

describe('library routes', () => {
  it('needs a signed-in member of the org, and an owner to change anything', async () => {
    const t = await setup();
    expect((await t.call(null, 'GET', 'playbooks')).status).toBe(401);
    expect((await t.call(t.stranger, 'GET', 'playbooks')).status).toBe(404);
    expect((await t.call(t.member, 'GET', 'playbooks')).body).toEqual({ playbooks: [] });
    expect((await t.call(t.member, 'POST', 'playbooks', { templateId: 'roofing' })).status).toBe(403);
    expect((await t.call(t.owner, 'GET', 'templates')).body).toEqual({ playbooks: PLAYBOOK_TEMPLATES, services: SERVICE_TEMPLATES });
  });

  it('adds a playbook from a template, changes a number and drops its source', async () => {
    const t = await setup();
    const added = await t.call(t.owner, 'POST', 'playbooks', { templateId: 'roofing' });
    expect(added.status).toBe(201);
    const p = added.body as OrgPlaybook;
    expect(p).toMatchObject({ templateId: 'roofing', name: 'Roofing', numbers: PLAYBOOK_TEMPLATES[0]!.values });
    expect(p.sources.margin).toMatch(/^https:/);

    const changed = await t.call(t.owner, 'PATCH', 'playbooks', { numbers: { margin: 0.25 } }, p.id);
    expect(changed.body).toMatchObject({ numbers: { ...p.numbers, margin: 0.25 }, sources: { ...p.sources, margin: null } });
    expect((await t.call(t.member, 'GET', 'playbooks')).body.playbooks).toEqual([changed.body]);

    expect((await t.call(t.owner, 'PATCH', 'playbooks', { numbers: { conv: 3 } }, p.id)).status).toBe(400);
    expect((await t.call(t.owner, 'PATCH', 'playbooks', { name: 'X' }, 'nope')).status).toBe(404);
    expect((await t.call(t.owner, 'DELETE', 'playbooks', undefined, p.id)).status).toBe(204);
    expect((await t.call(t.owner, 'GET', 'playbooks')).body).toEqual({ playbooks: [] });
  });

  it('keeps a published stay rate, and takes the org’s own customer numbers', async () => {
    const t = await setup();
    const gym = (await t.call(t.owner, 'POST', 'playbooks', { templateId: 'gym' })).body as OrgPlaybook;
    expect(gym.numbers.stay).toBeCloseTo(0.507, 3);
    expect(gym.sources.stay).toMatch(/^https:/);
    const changed = (await t.call(t.owner, 'PATCH', 'playbooks', { numbers: { existing: 129, stay: 0 } }, gym.id)).body as OrgPlaybook;
    expect(changed.numbers).toEqual({ ...gym.numbers, existing: 129, stay: 0 });
    expect(changed.sources.stay).toBeNull();
    expect((await t.call(t.owner, 'PATCH', 'playbooks', { numbers: { stay: 1.2 } }, gym.id)).status).toBe(400);
  });

  it('knows which library services keep customers', async () => {
    const t = await setup();
    await t.call(t.owner, 'POST', 'services', { templateId: 'rebooking', price: 900 });
    await t.call(t.owner, 'POST', 'services', { name: 'Voice Intake', lever: 'leads', does: 'Answers calls.' });
    const { services } = await libraryFinder((id) => t.server.control.openOrgDb(id))(t.org.id, null);
    expect(services.map((s) => [s.name, s.stage])).toEqual([['Rebooking Reminders', 'stay'], ['Voice Intake', null]]);
  });

  it('adds services with no price until the org sets one, and its own services', async () => {
    const t = await setup();
    const fromTemplate = (await t.call(t.owner, 'POST', 'services', { templateId: 'speed-to-lead' })).body as OrgService;
    expect(fromTemplate).toMatchObject({ name: 'Speed to Lead', lever: 'conv', price: null });
    const priced = await t.call(t.owner, 'PATCH', 'services', { price: 1500 }, fromTemplate.id);
    expect(priced.body.price).toBe(1500);

    const own = await t.call(t.owner, 'POST', 'services', { name: 'Voice AI Intake', lever: 'leads', does: 'Answers and qualifies inbound calls.', price: 4000 });
    expect(own.status).toBe(201);
    expect((await t.call(t.owner, 'POST', 'services', { name: 'X', lever: 'nope', does: 'y' })).status).toBe(400);
    expect((await t.call(t.owner, 'POST', 'services', { templateId: 'speed-to-lead', price: -1 })).status).toBe(400);
    expect((await t.call(t.member, 'GET', 'services')).body.services.map((s: OrgService) => [s.name, s.price])).toEqual([
      ['Speed to Lead', 1500],
      ['Voice AI Intake', 4000],
    ]);
  });

  it('keeps each org to its own library', async () => {
    const t = await setup();
    const other = await t.server.control.createOrg({ name: 'Other' });
    await t.server.control.addMember(other.id, t.owner.userId, 'owner');
    await t.call(t.owner, 'POST', 'services', { templateId: 'reactivation' }, undefined, other.id);
    expect((await t.call(t.owner, 'GET', 'services')).body).toEqual({ services: [] });
  });
});

describe('the report uses the org library', () => {
  it('a playbook and prices the org sets change the focus and the fixes in the next report', async () => {
    const t = await setup();
    const find = libraryFinder((id) => t.server.control.openOrgDb(id));
    const report = async () => {
      const { playbook, services } = await find(t.org.id, 'residential roofing');
      return buildReport({ prospect: { name: 'A', email: 'a@b.co', website: 'https://b.co' }, research: null, problems: [], playbook, services, notes: [] });
    };
    expect((await report()).focus).toBeNull();

    await t.call(t.owner, 'POST', 'playbooks', { templateId: 'roofing' });
    const speed = (await t.call(t.owner, 'POST', 'services', { templateId: 'speed-to-lead', price: 2000 })).body as OrgService;
    await t.call(t.owner, 'POST', 'services', { templateId: 'quote-follow-up', price: 900 });
    await t.call(t.owner, 'POST', 'services', { templateId: 'reactivation', price: 500 });

    const first = await report();
    const roofing = PLAYBOOK_TEMPLATES.find((p) => p.id === 'roofing')!.values;
    expect(first.focus).toMatchObject({ lever: 'conv', playbook: 'Roofing', gain: Math.round(liftGain(roofing, 'conv')) });
    // Only fixes for the focus lever, cheapest first.
    expect(first.fixes.map((f) => [f.name, f.price])).toEqual([
      ['Quote Follow-Up', 900],
      ['Speed to Lead', 2000],
    ]);

    await t.call(t.owner, 'PATCH', 'services', { price: 400 }, speed.id);
    expect((await report()).fixes.map((f) => f.name)).toEqual(['Speed to Lead', 'Quote Follow-Up']);
  });
});
