import { mkdtemp, readFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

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
