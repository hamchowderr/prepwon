import { describe, expect, it } from 'vitest';

import { FluentCrm } from '../src/index.ts';

/**
 * Responses in the shapes FluentCRM 2.x's REST API returns (subscribers list,
 * create, update, note), served at the fetch boundary. Each call is recorded.
 */
type Call = { method: string; path: string; body: unknown; auth: string | null };

function fakeFetch(routes: Record<string, unknown>) {
  const calls: Call[] = [];
  const impl: typeof fetch = async (input, init) => {
    const url = new URL(String(input));
    const method = init?.method ?? 'GET';
    const path = url.pathname.replace('/wp-json/fluent-crm/v2', '');
    calls.push({
      method,
      path: path + url.search,
      body: init?.body ? JSON.parse(String(init.body)) : undefined,
      auth: new Headers(init?.headers).get('authorization'),
    });
    const key = `${method} ${path}`;
    if (!(key in routes)) return new Response('{"message":"echo of request"}', { status: 404 });
    return Response.json(routes[key]);
  };
  return { impl, calls };
}

const contact = {
  id: 42,
  email: 'Owner@Example.com',
  first_name: 'Ada',
  last_name: 'Lee',
  custom_fields: { prepwon_score: '71', industry: ['Dental', 'Clinic'], empty: '  ' },
};

const crm = (routes: Record<string, unknown>) => {
  const fake = fakeFetch(routes);
  return { crm: new FluentCrm({ url: 'https://crm.example.com/', auth: 'user:app-pass', fetch: fake.impl }), calls: fake.calls };
};

describe('FluentCRM adapter', () => {
  it('finds a contact by exact email and reads its fields', async () => {
    const { crm: c, calls } = crm({ 'GET /subscribers': { subscribers: { data: [{ ...contact, email: 'other@example.com', id: 1 }, contact] } } });

    const found = await c.findContact('owner@example.com');

    expect(found).toEqual({
      id: '42',
      email: 'Owner@Example.com',
      firstName: 'Ada',
      lastName: 'Lee',
      fields: { prepwon_score: '71', industry: 'Dental, Clinic' },
    });
    expect(calls[0]!.path).toContain('custom_fields=true');
    expect(calls[0]!.auth).toBe(`Basic ${Buffer.from('user:app-pass').toString('base64')}`);
  });

  it('returns null and creates nothing when no contact has the email', async () => {
    const { crm: c, calls } = crm({ 'GET /subscribers': { subscribers: { data: [] } } });
    expect(await c.findContact('nobody@example.com')).toBeNull();
    expect(calls.map((x) => x.method)).toEqual(['GET']);
  });

  it('reads a contact with no custom fields (FluentCRM sends [])', async () => {
    const { crm: c } = crm({ 'GET /subscribers': { subscribers: { data: [{ ...contact, custom_fields: [] }] } } });
    expect((await c.findContact('owner@example.com'))?.fields).toEqual({});
  });

  it('adds a missing contact as transactional, keeps an existing one', async () => {
    const missing = crm({ 'GET /subscribers': { subscribers: { data: [] } }, 'POST /subscribers': { contact: { id: 7 } } });
    expect(await missing.crm.ensureContact('New@Example.com', 'Grace Brewster Hopper')).toBe('7');
    expect(missing.calls[1]!.body).toEqual({
      email: 'new@example.com',
      first_name: 'Grace',
      last_name: 'Brewster Hopper',
      status: 'transactional',
    });

    const existing = crm({ 'GET /subscribers': { subscribers: { data: [contact] } } });
    expect(await existing.crm.ensureContact('owner@example.com')).toBe('42');
    expect(existing.calls).toHaveLength(1);
  });

  it("writes Prepwon's own fields, adding the missing ones beside those already there", async () => {
    const industry = { type: 'text', label: 'Industry', slug: 'industry', group: 'Default' };
    const score = { type: 'text', label: 'Score', slug: 'prepwon_score' };
    const routes: Record<string, unknown> = { 'PUT /subscribers/42': { message: 'updated' }, 'PUT /custom-fields/contacts': {}, 'GET /custom-fields/contacts': { fields: [industry, score] } };
    const { crm: c, calls } = crm(routes);
    await c.writeOwnFields('42', { prepwon_score: '80' });
    expect(calls.map((x) => x.method + ' ' + x.path)).toEqual(['GET /custom-fields/contacts', 'PUT /subscribers/42']);
    expect(calls[1]!.body).toEqual({ custom_values: { prepwon_score: '80' } });

    // FluentCRM saves the whole list at once; one that comes back short stops the write.
    await expect(c.writeOwnFields('42', { prepwon_focus: 'Leads' })).rejects.toThrow('did not keep');
    const added = { type: 'textarea', label: 'Prepwon Focus', slug: 'prepwon_focus', group: 'Prepwon' };
    expect(calls.find((x) => x.method === 'PUT' && x.path.startsWith('/custom'))!.body).toEqual({ fields: [industry, score, added] });
    expect(calls.filter((x) => x.path === '/subscribers/42')).toHaveLength(1);
  });

  it('never saves a field list it could not read', async () => {
    const { crm: c, calls } = crm({ 'GET /custom-fields/contacts': { message: 'busy' }, 'PUT /custom-fields/contacts': {} });
    await expect(c.writeOwnFields('42', { prepwon_focus: 'Leads' })).rejects.toThrow('did not list');
    expect(calls).toHaveLength(1);
  });

  it('refuses to write any field that is not Prepwon’s, and sends nothing', async () => {
    const { crm: c, calls } = crm({ 'PUT /subscribers/42': { message: 'updated' } });
    await expect(c.writeOwnFields('42', { prepwon_score: '80', industry: 'Retail' })).rejects.toThrow(/refused: industry/);
    expect(calls).toHaveLength(0);
  });

  it('adds a note of the given kind', async () => {
    const { crm: c, calls } = crm({ 'POST /subscribers/42/notes': { note: { id: 3 } } });
    expect(await c.addNote('42', { title: 'Call recap', html: '<p>Next step: proposal</p>', kind: 'meeting' })).toBe('3');
    expect(calls[0]!.body).toEqual({ note: { title: 'Call recap', description: '<p>Next step: proposal</p>', type: 'meeting' } });
  });

  it('removes a note from its contact, and says so when it cannot', async () => {
    const { crm: c, calls } = crm({ 'DELETE /subscribers/42/notes/3': { message: 'deleted' } });
    await c.removeNote('42', '3');
    expect(calls.map((x) => [x.method, x.path])).toEqual([['DELETE', '/subscribers/42/notes/3']]);
    await expect(c.removeNote('42', '4')).rejects.toThrow('answered 404');
    expect(c.name).toMatch(/^fluentcrm https:/);
  });

  it('reports a failed call by status only, without the response body', async () => {
    const { crm: c } = crm({});
    const error = await c.findContact('owner@example.com').catch((e: Error) => e);
    expect(String(error)).toBe('Error: FluentCRM GET /subscribers answered 404');
  });
});
