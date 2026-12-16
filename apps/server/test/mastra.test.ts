import { createHonoServer } from '@mastra/deployer/server';
import { describe, expect, it } from 'vitest';

import { BOOKINGS_SECRET_HEADER, createMastra } from '../src/app.ts';
import { PUBLIC_URL, testServer, tick } from './helpers.ts';

/** The real Mastra server app (Hono) with the routes, answered in process: no port is opened. */
async function app() {
  const server = await testServer();
  const hono = await createHonoServer(createMastra(server.handlers), { tools: {} });
  const request = (path: string, init: RequestInit = {}) => hono.request(`${PUBLIC_URL}${path}`, init);
  return { ...server, request };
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
});
