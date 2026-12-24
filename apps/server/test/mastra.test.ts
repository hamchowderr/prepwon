import { createHonoServer } from '@mastra/deployer/server';
import { describe, expect, it } from 'vitest';

import { apiRoutes, BOOKINGS_SECRET_HEADER, createMastra, MASTRA_API_PREFIX } from '../src/app.ts';
import { PUBLIC_URL, testServer, tick } from './helpers.ts';

/** The real Mastra server app (Hono) with the routes, answered in process: no port is opened. */
async function app() {
  const server = await testServer();
  const hono = await createHonoServer(createMastra(server.handlers), { tools: {} });
  const request = (path: string, init: RequestInit = {}) => hono.request(`${PUBLIC_URL}${path}`, init);
  return { ...server, hono, request };
}

const postJson = (body: unknown, headers: Record<string, string> = {}): RequestInit => ({
  method: 'POST',
  headers: { 'content-type': 'application/json', origin: PUBLIC_URL, ...headers },
  body: JSON.stringify(body),
});

describe('the Mastra server', () => {
  it('answers /health', async () => {
    const { request } = await app();
    const res = await request('/health');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ success: true });
  });

  it('signs a user in with an emailed code through /api/auth', async () => {
    const { request, sent } = await app();
    expect((await request('/api/auth/email-otp/send-verification-otp', postJson({ email: 'rep@example.com', type: 'sign-in' }))).status).toBe(200);
    await tick();
    expect(sent).toHaveLength(1);

    const signedIn = await request('/api/auth/sign-in/email-otp', postJson({ email: 'rep@example.com', otp: sent[0]!.code }));
    expect(signedIn.status).toBe(200);
    const cookie = signedIn.headers.get('set-cookie')!.split(';')[0]!;
    const session = (await (await request('/api/auth/get-session', { headers: { cookie } })).json()) as { user: { email: string } };
    expect(session.user.email).toBe('rep@example.com');
  });

  it('stores a booking with the right secret and refuses a wrong one', async () => {
    const { request, control } = await app();
    const org = await control.createOrg({ name: 'Org A' });
    const secret = await control.setBookingsSecret(org.id);
    const booking = {
      prospectEmail: 'owner@example.com',
      prospectName: 'Ada Lee',
      website: 'https://example.com',
      meetingUrl: 'https://meet.example.com/abc',
      startAt: '2026-12-17T17:00:00Z',
    };

    expect((await request(`/orgs/${org.id}/bookings`, postJson(booking, { [BOOKINGS_SECRET_HEADER]: 'wrong' }))).status).toBe(401);
    const res = await request(`/orgs/${org.id}/bookings`, postJson(booking, { [BOOKINGS_SECRET_HEADER]: secret }));
    expect(res.status).toBe(201);
    const { id } = (await res.json()) as { id: string };
    const { rows } = await (await control.openOrgDb(org.id)).execute('SELECT id, prospect_email FROM bookings');
    expect(rows.map((r) => ({ ...r }))).toEqual([{ id, prospect_email: 'owner@example.com' }]);
  });

  it('serves nothing but the app\'s own routes and /health', async () => {
    const { hono, handlers } = await app();
    const own = new Set(['/health', ...apiRoutes(handlers).map((r) => r.path)]);
    // Mastra lets no middleware refuse its own sign-in endpoints; the next check shows they hold nothing here.
    const signIn = `${MASTRA_API_PREFIX}/auth/`;
    const others = hono.routes.filter((r) => r.path.startsWith('/') && r.path !== '/*' && !own.has(r.path) && !r.path.startsWith(signIn));
    // Mastra registers its agents, workflow runs, memory and logs; were none found, this test would check nothing.
    expect(others.filter((r) => r.path.startsWith(`${MASTRA_API_PREFIX}/`)).length).toBeGreaterThan(50);
    const open: string[] = [];
    for (const { method, path } of others) {
      const res = await hono.request(`${PUBLIC_URL}${path.replace(/:[^/]+/g, 'x').replace(/\*/g, 'x')}`, { method: method === 'ALL' ? 'GET' : method });
      if (res.status !== 404) open.push(`${method} ${path} ${res.status}`);
    }
    expect(open).toEqual([]);
    expect(await (await hono.request(`${PUBLIC_URL}${signIn}capabilities`)).json()).toEqual({ enabled: false, login: null });
  });

  it('gives a stranger no agents, saved runs or welcome page', async () => {
    const { request } = await app();
    for (const path of ['agents', 'workflows', 'workflows/booking/runs', 'memory/threads', 'tools', 'logs'].map((p) => `${MASTRA_API_PREFIX}/${p}`).concat('/', '/%6dastra/agents', '//mastra/agents'))
      expect([path, (await request(path)).status]).toEqual([path, 404]);
    expect((await request(`${MASTRA_API_PREFIX}/agents/companyProfile/generate`, postJson({ messages: 'hi' }))).status).toBe(404);
  });
});
