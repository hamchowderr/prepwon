/** The playbook and service routes, signed in through the real sign-in, on temp databases. */
import { liftGain, PLAYBOOK_TEMPLATES, SERVICE_TEMPLATES, type Values } from '@prepwon/domain';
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

  it('takes a one-time price, a monthly price or both', async () => {
    const t = await setup();
    const add = async (body: object) => (await t.call(t.owner, 'POST', 'services', { lever: 'leads', does: 'It does.', ...body })).body as OrgService;
    expect(await add({ name: 'Once', price: 900 })).toMatchObject({ price: 900, monthly: null });
    expect(await add({ name: 'Monthly', monthly: 297 })).toMatchObject({ price: null, monthly: 297 });
    const both = await add({ name: 'Both', price: 1500, monthly: 497 });
    expect(both).toMatchObject({ price: 1500, monthly: 497 });
    // Changing one leaves the other alone.
    expect((await t.call(t.owner, 'PATCH', 'services', { monthly: null }, both.id)).body).toMatchObject({ price: 1500, monthly: null });
    expect((await t.call(t.owner, 'PATCH', 'services', { monthly: -5 }, both.id)).status).toBe(400);

    const find = libraryFinder((id) => t.server.control.openOrgDb(id));
    expect((await find(t.org.id, null)).services.map((s) => [s.name, s.price, s.monthly])).toEqual([['Both', 1500, null], ['Monthly', null, 297], ['Once', 900, null]]);
  });

  it('keeps what a service costs to run, and clears it with an empty box', async () => {
    const t = await setup();
    const made = (await t.call(t.owner, 'POST', 'services', { templateId: 'missed-call-text', price: 1200 })).body as OrgService;
    expect(made).toMatchObject({ runningNote: null, runningLimit: null });
    const patch = (body: object) => t.call(t.owner, 'PATCH', 'services', body, made.id);
    expect((await patch({ runningNote: '  Texts, billed to you ', runningLimit: 40 })).body).toMatchObject({ price: 1200, runningNote: 'Texts, billed to you', runningLimit: 40 });
    expect((await patch({ monthly: 150 })).body).toMatchObject({ monthly: 150, runningNote: 'Texts, billed to you', runningLimit: 40 });
    expect((await patch({ runningNote: ' ' })).body).toMatchObject({ runningNote: null, runningLimit: 40 });
    expect((await patch({ runningLimit: -1 })).status).toBe(400);
    expect((await patch({ runningNote: 'x'.repeat(161) })).status).toBe(400);
  });

  it('keeps a whole paid trial or none', async () => {
    const t = await setup();
    const trial = { price: 200, days: 14, works: 'It answers nine calls in ten', after: 'Full price, or we switch it off' };
    const made = (await t.call(t.owner, 'POST', 'services', { templateId: 'voice-agent', price: 3000, trial })).body as OrgService;
    expect(made.trial).toEqual(trial);
    const patch = (body: object) => t.call(t.owner, 'PATCH', 'services', body, made.id);
    expect((await patch({ price: 2500 })).body).toMatchObject({ price: 2500, trial });
    for (const wrong of [{ works: ' ' }, { days: 0 }, { days: 1.5 }, { price: -1 }, { after: undefined }]) expect((await patch({ trial: { ...trial, ...wrong } })).status).toBe(400);
    expect((await patch({ trial: null })).body).toMatchObject({ price: 2500, trial: null });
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
    const roofing = PLAYBOOK_TEMPLATES.find((p) => p.id === 'roofing')!.values as Values;
    expect(first.focus).toMatchObject({ lever: 'conv', playbook: 'Roofing', gain: Math.round(liftGain(roofing, 'conv')) });
    // Only fixes for the focus lever, cheapest first.
    expect(first.fixes.map((f) => [f.name, f.price])).toEqual([
      ['Quote Follow-Up', 900],
      ['Speed to Lead', 2000],
    ]);

    await t.call(t.owner, 'PATCH', 'services', { price: 400 }, speed.id);
    expect((await report()).fixes.map((f) => f.name)).toEqual(['Speed to Lead', 'Quote Follow-Up']);
  });

  it('takes the numbers of the kind of business the site shows, or asks for the mix first', async () => {
    const t = await setup();
    const find = libraryFinder((id) => t.server.control.openOrgDb(id));
    const report = async (industry: string, siteText: string) => {
      const { playbook, services } = await find(t.org.id, industry, { siteText });
      return buildReport({ prospect: { name: 'A', email: 'a@b.co', website: 'https://b.co' }, research: null, problems: [], playbook, services, notes: [] });
    };
    const added = (await t.call(t.owner, 'POST', 'playbooks', { templateId: 'cleaning' })).body as OrgPlaybook;
    const cleaning = PLAYBOOK_TEMPLATES.find((p) => p.id === 'cleaning')!;
    expect(added.variants).toEqual(cleaning.variants);

    const commercial = await report('commercial cleaning', '');
    expect(commercial).toMatchObject({ variant: 'Commercial Cleaning', askFirst: null, focus: { playbook: cleaning.name, gain: null } });
    const values = cleaning.variants!.find((v) => v.name === 'Commercial Cleaning')!.values;
    // An unpublished number is a null to ask for, never a made-up one.
    expect(commercial.numbersToAsk.slice(0, 5).map((n) => n.usual)).toEqual([values.leads, values.conv, values.tx, values.sale, values.margin]);
    expect(commercial.numbersToAsk.some((n) => n.usual === null)).toBe(true);
    // Each published number names its page; one with no page names none.
    const { sources } = cleaning.variants!.find((v) => v.name === 'Commercial Cleaning')!;
    expect(commercial.numbersToAsk.slice(0, 5).map((n) => n.usualSource ?? null)).toEqual([sources.leads, sources.conv, sources.tx, sources.sale, sources.margin]);
    expect(commercial.numbersToAsk.some((n) => n.usualSource)).toBe(true);
    expect(commercial.focus!.lever).toBe('conv');

    const unclear = await report('cleaning service', 'We clean. Call us.');
    expect(unclear).toMatchObject({
      variant: null,
      askFirst: 'How does your work split between home cleaning and commercial cleaning?',
      // No page gives a cleaning margin before overhead, so there is no estimate to show.
      focus: { lever: 'conv', gain: null },
    });
    await t.call(t.owner, 'PATCH', 'playbooks', { numbers: { margin: 0.5 } }, added.id);
    expect((await report('cleaning service', '')).focus!.gain).toBe(Math.round(liftGain({ ...cleaning.values, margin: 0.5 }, 'conv')));
    expect(unclear.numbersToAsk.find((n) => n.lever === 'margin')).toMatchObject({ name: 'Kept From Each Sale Before Overhead', question: expect.stringContaining('labor and materials') });
    expect(unclear.numbersToAsk[0]).not.toHaveProperty('usual');

    await t.call(t.owner, 'POST', 'playbooks', { templateId: 'detailing' });
    expect((await report('car detailing', 'Ceramic coating. Paint protection film. Window tint. Ceramic coating packages.')).variant).toBe('Coating And Film');
    // The live call reads the kind the report saved.
    expect((await find(t.org.id, 'car detailing', { variant: 'Coating And Film' })).playbook!.variant).toBe('Coating And Film');
    expect((await find(t.org.id, 'car detailing', { variant: 'Gone' })).playbook!.variant).toBeNull();
  });

  it('loads a playbook copied before variants, and reports on it as before', async () => {
    const t = await setup();
    const added = (await t.call(t.owner, 'POST', 'playbooks', { templateId: 'cleaning' })).body as OrgPlaybook;
    const db = await t.server.control.openOrgDb(t.org.id);
    await db.execute({ sql: 'UPDATE playbooks SET variants = NULL WHERE id = ?', args: [added.id] });
    expect((await t.call(t.owner, 'GET', 'playbooks')).body.playbooks).toEqual([{ ...added, variants: [] }]);

    const { playbook } = await libraryFinder((id) => t.server.control.openOrgDb(id))(t.org.id, 'commercial cleaning', { siteText: 'Office cleaning.' });
    expect(playbook).toMatchObject({ values: added.numbers, variant: null, askFirst: null });
    // Changing a number later leaves it that way.
    expect((await t.call(t.owner, 'PATCH', 'playbooks', { numbers: { sale: 200 } }, added.id)).body).toMatchObject({ variants: [], numbers: { sale: 200 } });
  });
});
