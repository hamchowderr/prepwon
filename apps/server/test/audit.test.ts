/** Lead leak audits through the real handlers: made from a report and a call, changed by the rep, and opened by the owner's signed link. */
import { type CallState, NO_AUDIT_INPUTS, newCall, type Report } from '@prepwon/domain';
import { describe, expect, it } from 'vitest';

import { auditToken } from '../src/audit/handlers.ts';
import { followUpToken } from '../src/followup/write-email.ts';
import { PUBLIC_URL, SECRET, signIn, testServer } from './helpers.ts';

const AT = '2026-12-17T10:00:00Z';
const report = (over: Partial<Report> = {}) =>
  ({
    company: { name: 'Ridge Roofing Co' },
    industry: 'Roofing',
    facts: [{ field: 'rating', label: 'Rating', value: '4.6 from 212 reviews', source: 'https://ridge.example/reviews', quote: '4.6 from 212 reviews' }],
    openQuestions: [{ field: 'reply_speed', label: 'Reply Speed', question: 'REP ONLY question', checked: 'The contact page' }],
    problems: [{ lever: 'conv', problem: 'Calls during jobs may go to voicemail.', quote: 'Leave a message', source: 'https://ridge.example/contact', ask: 'REP ONLY ask', basis: 'business' }],
    fixes: [],
    notes: ['REP ONLY note'],
    ...over,
  }) as unknown as Report;
const CALL: CallState = {
  ...newCall(),
  transcript: [{ speaker: 'Dana', text: 'Three in ten turn into a job. A roof is twelve thousand.', at: 4, rep: false }],
  said: { conv: { value: 0.3, quote: 'Three in ten turn into a job', at: 4 }, sale: { value: 12000, quote: 'A roof is twelve thousand', at: 4 } },
  askNext: { question: 'REP ONLY next', reason: 'REP ONLY reason', alternates: [] },
};
const LOG = { from: 'log', agreed: false, period: 'month', total: null, missed: 10, slow: null } as const;

async function setup({ price = 1500 as number | null } = {}) {
  const server = await testServer({ appUrl: 'https://app.prepwon.test' });
  const org = await server.control.createOrg({ name: 'Acme Automation', website: 'https://www.acme-automation.test' });
  const owner = await signIn(server, 'owner@acme-automation.test');
  const rep = await signIn(server, 'sam@acme-automation.test');
  const stranger = await signIn(server, 'other@else.test');
  await server.control.addMember(org.id, owner.userId, 'owner');
  await server.control.addMember(org.id, rep.userId, 'member');
  const db = await server.control.openOrgDb(org.id);
  await db.execute({ sql: 'INSERT INTO bookings (id, created_at, payload) VALUES (?, ?, ?)', args: ['bk1', AT, JSON.stringify({ prospectName: 'Dana Owner' })] });
  await db.execute({ sql: "INSERT INTO reports (id, booking_id, status, content, created_at, updated_at) VALUES ('r1', 'bk1', 'ready', ?, ?, ?)", args: [JSON.stringify(report()), AT, AT] });
  await db.execute({ sql: "INSERT INTO calls (id, booking_id, status, created_at) VALUES ('c1', 'bk1', 'scheduled', ?)", args: [AT] });
  await db.execute({ sql: "INSERT INTO live_calls (id, source, state, created_at, updated_at) VALUES ('c1', 'booking', ?, ?, ?)", args: [JSON.stringify(CALL), AT, AT] });
  await db.execute({ sql: "INSERT INTO services (id, template_id, name, lever, does, price, created_at, updated_at) VALUES ('sv1', 'missed-call-text', 'Missed-Call Text Back', 'leads', 'Does it.', ?, ?, ?)", args: [price, AT, AT] });

  const send = async (res: Promise<Response>) => {
    const r = await res;
    return { status: r.status, body: (await r.json()) as any };
  };
  const audit = (method: string, action?: 'make' | 'publish', body?: unknown, who: { cookie: string } | null = rep, bookingId = 'bk1') =>
    send(server.handlers.audit(new Request(`${PUBLIC_URL}/orgs/${org.id}/audits/${bookingId}`, { method, headers: who ? { cookie: who.cookie } : {}, body: body === undefined ? undefined : JSON.stringify(body) }), org.id, bookingId, action));
  const page = (query = '', who: { cookie: string } | null = null, token = auditToken(SECRET, org.id, 'bk1')) =>
    send(server.handlers.auditPublic(new Request(`${PUBLIC_URL}/audit/${org.id}/bk1?token=${token}${query}`, { headers: who ? { cookie: who.cookie } : {} }), org.id, 'bk1'));
  const fee = (who: { cookie: string }, method: string, body?: unknown) =>
    send(server.handlers.company(new Request(`${PUBLIC_URL}/orgs/${org.id}/company/audit-fee`, { method, headers: { cookie: who.cookie }, body: body === undefined ? undefined : JSON.stringify(body) }), org.id, 'audit-fee'));
  return { org, db, owner, rep, stranger, audit, page, fee };
}

const inputs = (over: object) => ({ ...NO_AUDIT_INPUTS, ...over });

describe('lead leak audits', () => {
  it('hears a calendar meeting too, whose bot keeps the call under its own id', async () => {
    const { db, audit } = await setup();
    await db.execute("DELETE FROM calls WHERE booking_id = 'bk1'");
    await db.execute({ sql: "INSERT INTO calendar_bots (id, event_id, calendar_id, status, booking_id, created_at, updated_at) VALUES ('c1', 'e1', 'cal', 'scheduled', 'bk1', ?, ?)", args: [AT, AT] });
    expect((await audit('POST', 'make')).body.audit.heard.sale).toMatchObject({ value: 12000 });
  });

  it('is made from the report and the call, and is the owner’s to open only once it is shared', async () => {
    const { org, audit, page, rep } = await setup();
    expect((await audit('GET')).body).toEqual({ audit: null, url: null });
    expect((await audit('PUT', undefined, NO_AUDIT_INPUTS)).status).toBe(404);

    const made = await audit('POST', 'make');
    expect(made.status).toBe(201);
    expect(made.body.url).toBe(`https://app.prepwon.test/a/${org.id}/bk1?token=${auditToken(SECRET, org.id, 'bk1')}`);
    expect(made.body.audit).toMatchObject({ publishedAt: null, changed: false, page: { from: 'Acme Automation', to: { name: 'Dana Owner', company: 'Ridge Roofing Co' }, fee: null }, heard: { rate: { value: 0.3 } } });

    expect((await page()).status).toBe(404);
    expect((await page('', rep)).status).toBe(200);

    const saved = await audit('PUT', undefined, inputs({ phone: LOG }));
    expect(saved.body.audit.page.findings.find((f: any) => f.id === 'missed-calls').cost.sum).toBe('10 × 30% × $12,000 = $36,000 a month');
    expect((await audit('POST', 'publish')).body.audit.publishedAt).toBeTruthy();
    const opened = await page();
    expect(opened.body.page.fix).toMatchObject({ name: 'Missed-Call Text Back', price: 1500, leak: { id: 'missed-calls' } });
    expect(JSON.stringify(opened.body)).not.toContain('REP ONLY');
    expect(opened.body.page.notChecked).toContainEqual({ name: 'The Reply Time You Promise', looked: 'We looked here: the contact page.' });
  });

  it('keeps the shared page as it was until the rep shares the changes', async () => {
    const { db, audit, page, rep } = await setup();
    await audit('POST', 'make');
    await audit('PUT', undefined, inputs({ phone: LOG }));
    await audit('POST', 'publish');
    const shared = (await page()).body.page;

    // The report is made again, a price changes and a finding comes off.
    await db.execute({ sql: 'UPDATE reports SET content = ?', args: [JSON.stringify(report({ problems: [] }))] });
    await db.execute('UPDATE services SET price = 2000');
    const after = await audit('PUT', undefined, inputs({ phone: LOG, removed: ['rating'] }));
    expect(after.body.audit.changed).toBe(true);
    expect(after.body.audit.page.findings.some((f: any) => f.id === 'rating')).toBe(false);
    // The rep can still see it to put it back, and the report's change waits for the audit to be made again.
    expect(after.body.audit.findings.map((f: any) => f.id)).toEqual(expect.arrayContaining(['rating', 'problem-calls-during-jobs-may-go-to-voicemail']));
    expect((await page()).body.page).toEqual(shared);
    expect((await page('&draft=1')).body.page).toEqual(shared);
    expect((await page('&draft=1', rep)).body.page.fix.price).toBe(2000);

    const again = await audit('POST', 'make');
    expect(again.body.audit.inputs.removed).toEqual(['rating']);
    expect(again.body.audit.findings.some((f: any) => f.id.startsWith('problem-'))).toBe(false);
    expect((await audit('POST', 'publish')).body.audit.changed).toBe(false);
    expect((await page()).body.page.fix.price).toBe(2000);
  });

  it('refuses a test the owner did not agree to, and numbers that cannot be right', async () => {
    const { audit } = await setup();
    await audit('POST', 'make');
    const test = { ...LOG, from: 'test', total: 5, missed: 3 };
    expect(await audit('PUT', undefined, inputs({ phone: test }))).toMatchObject({ status: 400, body: { message: 'A test counts only when the owner agreed to it on the call.' } });
    expect((await audit('PUT', undefined, inputs({ phone: { ...test, agreed: true } }))).status).toBe(200);
    for (const bad of [{ rate: 30 }, { rate: 0 }, { sale: -1 }, { quiet: 1.5 }, { extra: 1 }]) expect((await audit('PUT', undefined, inputs(bad))).status).toBe(400);
  });

  it('is not shared without a priced first fix', async () => {
    const { audit, page } = await setup({ price: null });
    await audit('POST', 'make');
    expect(await audit('POST', 'publish')).toMatchObject({ status: 400, body: { message: expect.stringMatching(/Set a price/) } });
    expect((await page()).status).toBe(404);
  });

  it('shows the fee an owner sets, with the days it comes off the build', async () => {
    const { owner, rep, audit, page, fee } = await setup();
    expect((await fee(rep, 'GET')).body).toEqual({ fee: null });
    expect((await fee(rep, 'PUT', { fee: { amount: 500, days: 30 } })).status).toBe(403);
    for (const bad of [{ amount: 500 }, { amount: 0, days: 30 }, { amount: 500, days: 0 }, { amount: 500, days: 1.5 }]) expect((await fee(owner, 'PUT', { fee: bad })).status).toBe(400);
    expect((await fee(owner, 'PUT', { fee: { amount: 500, days: 30 } })).body).toEqual({ fee: { amount: 500, days: 30 } });
    await audit('POST', 'make');
    await audit('POST', 'publish');
    expect((await page()).body.page.fee).toEqual({ amount: 500, days: 30 });
    expect((await fee(owner, 'PUT', { fee: null })).body).toEqual({ fee: null });
    expect((await audit('GET')).body.audit.page.fee).toBeNull();
  });

  it('opens for its own link and its own agency only', async () => {
    const { org, audit, page, stranger } = await setup();
    await audit('POST', 'make');
    expect((await audit('GET', undefined, undefined, null)).status).toBe(401);
    expect((await audit('GET', undefined, undefined, stranger)).status).toBeGreaterThanOrEqual(403);
    expect((await audit('POST', 'make', undefined, undefined, 'nope')).status).toBe(404);
    expect((await page('', stranger)).status).toBe(404);
    await audit('POST', 'publish');
    expect((await page('', null, 'wrong')).status).toBe(404);
    expect((await page('', null, followUpToken(SECRET, org.id, 'bk1'))).status).toBe(404);
  });

  it('takes a contact list as counts only, and refuses anything about a person', async () => {
    const { audit, db } = await setup();
    const contacts = { people: 900, stages: { interested: 500, active: 100, past: 250, unsorted: 50 }, services: [{ name: 'Roof Repair', interested: 300, active: 60, past: 90, unsorted: 10 }], oldLeads: 212, pastQuiet: 1, conflicts: 14, loneTags: 1, duplicates: 0, emailedNoSignup: null };
    await audit('POST', 'make');
    const saved = await audit('PUT', undefined, inputs({ contacts }));
    expect(saved.body.audit.page.list.people).toBe(900);
    expect(saved.body.audit.findings.map((f: any) => f.id)).toContain('old-leads');
    const refused = async (bad: object) => (await audit('PUT', undefined, inputs({ contacts: { ...contacts, ...bad } }))).status;
    expect(await refused({ rows: [{ email: 'dana@ridge.example' }] })).toBe(400);
    expect(await refused({ services: [{ ...contacts.services[0], name: 'dana@ridge.example' }] })).toBe(400);
    expect(await refused({ services: [{ ...contacts.services[0], name: 'Dana 555 010 2030' }] })).toBe(400);
    expect(await refused({ people: -1 })).toBe(400);
    expect(String((await db.execute('SELECT inputs FROM audits')).rows[0]!.inputs)).not.toMatch(/dana|555/i);
    // A web app from before lists existed sends none.
    const { contacts: _, ...older } = NO_AUDIT_INPUTS;
    expect((await audit('PUT', undefined, older)).status).toBe(200);
  });
});
