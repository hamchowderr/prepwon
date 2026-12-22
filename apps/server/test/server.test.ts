import { mkdtemp, readFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { BOOKINGS_SECRET_HEADER, MAX_BOOKING_BYTES } from '../src/app.ts';
import { BETA_WAITLIST } from '@prepwon/auth';
import { betaStore } from '@prepwon/db';

import { configFromEnv, openMastraStore, openServer, recallFromEnv } from '../src/server.ts';
import { PUBLIC_URL, SECRET, testServer, tick } from './helpers.ts';

const post = (path: string, body: unknown, headers: Record<string, string> = {}) =>
  new Request(`${PUBLIC_URL}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: PUBLIC_URL, ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });

describe('sign-in through /api/auth', () => {
  it('sends a code, signs in with it and returns the session', async () => {
    const { handlers, sent } = await testServer();

    const requested = await handlers.auth(post('/api/auth/email-otp/send-verification-otp', { email: 'rep@example.com', type: 'sign-in' }));
    expect(requested.status).toBe(200);
    await tick();
    expect(sent).toEqual([{ email: 'rep@example.com', code: expect.stringMatching(/^\d{6}$/) }]);

    const signedIn = await handlers.auth(post('/api/auth/sign-in/email-otp', { email: 'rep@example.com', otp: sent[0]!.code }));
    expect(signedIn.status).toBe(200);
    const cookie = signedIn.headers.get('set-cookie')!.split(';')[0]!;

    const session = await handlers.auth(new Request(`${PUBLIC_URL}/api/auth/get-session`, { headers: { cookie } }));
    expect(session.status).toBe(200);
    const body = (await session.json()) as { user: { email: string } };
    expect(body.user.email).toBe('rep@example.com');
  });

  it('refuses a wrong code and has no session without a cookie', async () => {
    const { handlers, sent } = await testServer();
    await handlers.auth(post('/api/auth/email-otp/send-verification-otp', { email: 'rep@example.com', type: 'sign-in' }));
    await tick();
    const wrong = sent[0]!.code === '000000' ? '111111' : '000000';

    const res = await handlers.auth(post('/api/auth/sign-in/email-otp', { email: 'rep@example.com', otp: wrong }));
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(res.headers.get('set-cookie')).toBeNull();

    const session = await handlers.auth(new Request(`${PUBLIC_URL}/api/auth/get-session`));
    expect(await session.json()).toBeNull();
  });
});

describe('closed beta sign-in', () => {
  async function waitlistServer() {
    const dir = await mkdtemp(join(tmpdir(), 'prepwon-beta-'));
    const sent: { email: string; code: string }[] = [];
    const server = await openServer(
      { controlUrl: `file:${join(dir, 'control.db')}`, dataDir: join(dir, 'orgs'), authSecret: SECRET, publicUrl: PUBLIC_URL, signUps: 'waitlist', adminEmails: new Set(['boss@example.com']) },
      async (email, code) => {
        sent.push({ email, code });
      },
    );
    return { ...server, sent, done: async () => (server.control.close(), rm(dir, { recursive: true, force: true })) };
  }

  it('sends no code to a stranger, and one to an admin or an approved email', async () => {
    const server = await waitlistServer();
    const ask = (email: string) => server.handlers.auth(post('/api/auth/email-otp/send-verification-otp', { email, type: 'sign-in' }));
    try {
      const refused = await ask('stranger@example.com');
      expect(refused.status).toBe(403);
      expect(await refused.json()).toMatchObject({ code: BETA_WAITLIST });

      expect((await ask('boss@example.com')).status).toBe(200);
      const beta = betaStore(server.control.client);
      await beta.join('rep@example.com');
      expect((await ask('rep@example.com')).status).toBe(403);
      await beta.approve('rep@example.com', 'boss@example.com');
      expect((await ask('rep@example.com')).status).toBe(200);
      await tick();
      expect(server.sent.map((s) => s.email)).toEqual(['boss@example.com', 'rep@example.com']);
    } finally {
      await server.done();
    }
  });
});

const booking = {
  prospectEmail: 'Owner@Example.com',
  prospectName: 'Ada Lee',
  website: 'https://example.com',
  meetingUrl: 'https://meet.example.com/abc',
  startAt: '2026-12-17T09:00:00-08:00',
  source: 'scheduler',
  answers: { team: '5' },
};

async function withOrg() {
  const server = await testServer();
  const org = await server.control.createOrg({ name: 'Org A' });
  const secret = await server.control.setBookingsSecret(org.id);
  return { ...server, org, secret };
}

describe('POST /orgs/:orgId/bookings', () => {
  it("stores a booking with the right secret in the organisation's database", async () => {
    const { handlers, control, org, secret } = await withOrg();
    const other = await control.createOrg({ name: 'Org B' });

    const res = await handlers.bookings(post(`/orgs/${org.id}/bookings`, booking, { [BOOKINGS_SECRET_HEADER]: secret }), org.id);
    expect(res.status).toBe(201);
    const { id } = (await res.json()) as { id: string };

    const { rows } = await (await control.openOrgDb(org.id)).execute({ sql: 'SELECT * FROM bookings WHERE id = ?', args: [id] });
    expect(rows).toHaveLength(1);
    const row = rows[0]!;
    expect(row.prospect_email).toBe('owner@example.com');
    expect(row.prospect_website).toBe('https://example.com');
    expect(row.meeting_url).toBe('https://meet.example.com/abc');
    expect(row.starts_at).toBe('2026-12-17T17:00:00.000Z');
    expect(JSON.parse(String(row.payload))).toEqual(booking);

    expect((await (await control.openOrgDb(other.id)).execute('SELECT id FROM bookings')).rows).toHaveLength(0);
  });

  it('answers a repeated delivery with the first booking and starts nothing again', async () => {
    const started: string[] = [];
    const server = await testServer({ onBooking: async (_org, id) => started.push(id) });
    const org = await server.control.createOrg({ name: 'Org A' });
    const secret = await server.control.setBookingsSecret(org.id);
    const send = async (body: unknown) => {
      const res = await server.handlers.bookings(post(`/orgs/${org.id}/bookings`, body, { [BOOKINGS_SECRET_HEADER]: secret }), org.id);
      return { status: res.status, body: (await res.json()) as { id: string; repeated?: boolean } };
    };

    const first = await send(booking);
    // The same booking again, with the email in other case and the time in another zone.
    const again = await send({ ...booking, prospectEmail: 'OWNER@example.com', startAt: '2026-12-17T17:00:00Z' });
    expect(first.status).toBe(201);
    expect(again).toEqual({ status: 200, body: { id: first.body.id, status: 'repeated' } });

    const moved = await send({ ...booking, startAt: '2026-12-18T09:00:00-08:00' });
    expect(moved.status).toBe(201);

    // The scheduling tool's own id wins: the same id at a new time moves that booking.
    const a = await send({ ...booking, bookingId: 'fb-42' });
    const b = await send({ ...booking, bookingId: 'fb-42', startAt: '2026-12-19T09:00:00-08:00' });
    expect(b).toEqual({ status: 200, body: { id: a.body.id, status: 'moved' } });

    const db = await server.control.openOrgDb(org.id);
    expect((await db.execute('SELECT id FROM bookings')).rows).toHaveLength(3);
    expect(started).toEqual([first.body.id, moved.body.id, a.body.id]);
  });

  it('stores one booking when two deliveries arrive at once', async () => {
    const { handlers, control, org, secret } = await withOrg();
    const res = await Promise.all([1, 2, 3].map(() => handlers.bookings(post(`/orgs/${org.id}/bookings`, booking, { [BOOKINGS_SECRET_HEADER]: secret }), org.id)));
    expect(res.map((r) => r.status).sort()).toEqual([200, 200, 201]);
    expect((await (await control.openOrgDb(org.id)).execute('SELECT id FROM bookings')).rows).toHaveLength(1);
  });

  it('refuses a wrong or missing secret and stores nothing', async () => {
    const { handlers, control, org, secret } = await withOrg();
    const other = await control.createOrg({ name: 'Org B' });
    const otherSecret = await control.setBookingsSecret(other.id);

    for (const headers of <Record<string, string>[]>[{ [BOOKINGS_SECRET_HEADER]: `${secret}x` }, { [BOOKINGS_SECRET_HEADER]: otherSecret }, {}]) {
      const res = await handlers.bookings(post(`/orgs/${org.id}/bookings`, booking, headers), org.id);
      expect(res.status).toBe(401);
    }
    expect((await (await control.openOrgDb(org.id)).execute('SELECT id FROM bookings')).rows).toHaveLength(0);
  });

  it('refuses every booking for an organisation with no secret set', async () => {
    const { handlers, control } = await testServer();
    const org = await control.createOrg({ name: 'Org A' });
    const res = await handlers.bookings(post(`/orgs/${org.id}/bookings`, booking, { [BOOKINGS_SECRET_HEADER]: '' }), org.id);
    expect(res.status).toBe(401);
  });

  it('answers 404 for an unknown organisation', async () => {
    const { handlers, secret } = await withOrg();
    const res = await handlers.bookings(post('/orgs/missing/bookings', booking, { [BOOKINGS_SECRET_HEADER]: secret }), 'missing');
    expect(res.status).toBe(404);
  });

  it('answers 400 for a body that is not JSON and 422 naming what a booking misses', async () => {
    const { handlers, control, org, secret } = await withOrg();
    const send = (body: unknown) => handlers.bookings(post(`/orgs/${org.id}/bookings`, body, { [BOOKINGS_SECRET_HEADER]: secret }), org.id);

    expect((await send('not json')).status).toBe(400);
    const { startAt: _, ...noStart } = booking;
    const missing = await send(noStart);
    expect(missing.status).toBe(422);
    expect(((await missing.json()) as { message: string }).message).toBe('Missing: Start Time');
    expect((await send({ ...booking, prospectEmail: 'not an email' })).status).toBe(422);
    // A time with no zone could be any zone, so it is not a start time.
    expect((await send({ ...booking, startAt: '2026-12-17 09:00' })).status).toBe(422);
    expect((await (await control.openOrgDb(org.id)).execute('SELECT id FROM bookings')).rows).toHaveLength(0);
  });

  it('answers 413 for a body over the limit', async () => {
    const { handlers, org, secret } = await withOrg();
    const big = { ...booking, notes: 'x'.repeat(MAX_BOOKING_BYTES) };
    const res = await handlers.bookings(post(`/orgs/${org.id}/bookings`, big, { [BOOKINGS_SECRET_HEADER]: secret }), org.id);
    expect(res.status).toBe(413);
  });
});

describe('configFromEnv', () => {
  it('uses the defaults and needs the auth secret', () => {
    expect(configFromEnv({ BETTER_AUTH_SECRET: 's' })).toEqual({
      controlUrl: 'file:./data/control.db',
      dataDir: './data/orgs',
      orgDb: { dataDir: './data/orgs' },
      authSecret: 's',
      publicUrl: 'http://localhost:4111',
      mastraUrl: 'file:./data/mastra.db',
      signUps: 'waitlist',
      adminEmails: new Set(),
    });
    expect(configFromEnv({ BETTER_AUTH_SECRET: 's', PREPWON_SIGN_UPS: 'open', PREPWON_ADMIN_EMAILS: 'Boss@Example.com' })).toMatchObject({
      signUps: 'open',
      adminEmails: new Set(['boss@example.com']),
    });
    expect(
      configFromEnv({
        BETTER_AUTH_SECRET: 's',
        PREPWON_CONTROL_DB_URL: 'libsql://control.example.com',
        PREPWON_DATA_DIR: '/data/orgs',
        PUBLIC_URL: 'https://app.example.com/',
        PREPWON_MASTRA_DB_URL: 'libsql://mastra.example.com',
      }),
    ).toMatchObject({ controlUrl: 'libsql://control.example.com', dataDir: '/data/orgs', publicUrl: 'https://app.example.com', mastraUrl: 'libsql://mastra.example.com' });
    expect(() => configFromEnv({})).toThrow(/BETTER_AUTH_SECRET/);
  });

  it('reads the control token and makes organisation databases on Turso when asked', () => {
    const config = configFromEnv({
      BETTER_AUTH_SECRET: 's',
      PREPWON_CONTROL_DB_TOKEN: 'control-token',
      PREPWON_ORG_DB: 'turso',
      TURSO_ORG: 'acme',
      TURSO_API_TOKEN: 'api-token',
      TURSO_GROUP_TOKEN: 'group-token',
    });
    expect(config.controlToken).toBe('control-token');
    expect(config.orgDb).toMatchObject({ orgAuthToken: 'group-token', provisionOrgDb: expect.any(Function) });
    expect(() => configFromEnv({ BETTER_AUTH_SECRET: 's', PREPWON_ORG_DB: 'turso' })).toThrow(/TURSO_ORG, TURSO_API_TOKEN, TURSO_GROUP_TOKEN/);
  });
});

describe('recallFromEnv', () => {
  it('makes a client only when a key is set, in the region given', () => {
    expect(recallFromEnv({})).toBeNull();
    expect(recallFromEnv({ RECALL_API_KEY: '  ' })).toBeNull();
    expect(recallFromEnv({ RECALL_API_KEY: 'k' })?.host).toBe('https://us-west-2.recall.ai');
    expect(recallFromEnv({ RECALL_API_KEY: 'k', RECALL_REGION: 'us-east-1' })?.host).toBe('https://us-east-1.recall.ai');
  });
});

describe('openMastraStore', () => {
  it('opens a store in a folder that does not exist yet', async () => {
    const root = await mkdtemp(join(tmpdir(), 'prepwon-mastra-'));
    let storage: Awaited<ReturnType<typeof openMastraStore>>['storage'] | undefined;
    try {
      const file = join(root, 'fresh', 'data', 'mastra.db');
      const opened = await openMastraStore(`file:${file}`);
      storage = opened.storage;
      expect(opened.memoryStore).toBeTruthy();
      await storage.init();
      expect((await stat(file)).isFile()).toBe(true);
    } finally {
      // Windows cannot delete an open database file, and keeps a memory-mapped one busy briefly after close.
      await storage?.close();
      await rm(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
    }
  });
});

describe('the server image', () => {
  it('keeps every database it writes on the /data volume', async () => {
    const dockerfile = await readFile(new URL('../Dockerfile', import.meta.url), 'utf8');
    expect(dockerfile).toMatch(/^VOLUME \/data$/m);
    for (const key of ['PREPWON_CONTROL_DB_URL', 'PREPWON_MASTRA_DB_URL', 'PREPWON_DATA_DIR']) {
      expect(dockerfile, key).toMatch(new RegExp(`${key}=(file:)?/data/`));
    }
  });
});
