import { DatabaseSync } from 'node:sqlite';

import { describe, expect, it, vi } from 'vitest';

import { type AuthOptions, createAuth, migrateAuth, signedInUser } from '../src/index.ts';

const SECRET = 'test-secret-that-is-at-least-32-characters-long';
const BASE_URL = 'http://localhost:3000';

async function setup(overrides: Partial<AuthOptions> = {}) {
  const sent: { email: string; code: string }[] = [];
  const options: AuthOptions = {
    database: new DatabaseSync(':memory:'),
    secret: SECRET,
    baseURL: BASE_URL,
    sendCode: async (email, code) => {
      sent.push({ email, code });
    },
    ...overrides,
  };
  await migrateAuth(options);
  return { auth: createAuth(options), sent };
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

async function requestCode(auth: ReturnType<typeof createAuth>, email: string) {
  await auth.api.sendVerificationOTP({ body: { email, type: 'sign-in' } });
  await tick();
}

describe('email code sign-in', () => {
  it('signs up a new user with the code they were sent', async () => {
    const { auth, sent } = await setup();
    await requestCode(auth, 'rep@example.com');

    expect(sent).toHaveLength(1);
    expect(sent[0]!.code).toMatch(/^\d{6}$/);

    const res = await auth.api.signInEmailOTP({
      body: { email: 'rep@example.com', otp: sent[0]!.code },
      asResponse: true,
    });
    expect(res.status).toBe(200);

    const cookie = res.headers.get('set-cookie')!.split(';')[0]!;
    const user = await signedInUser(auth, new Headers({ cookie }));
    expect(user?.email).toBe('rep@example.com');
  });

  it('refuses a wrong code', async () => {
    const { auth, sent } = await setup();
    await requestCode(auth, 'rep@example.com');
    const wrong = sent[0]!.code === '000000' ? '111111' : '000000';

    await expect(auth.api.signInEmailOTP({ body: { email: 'rep@example.com', otp: wrong } })).rejects.toThrow();
  });

  it('stores the code hashed, not as sent', async () => {
    const database = new DatabaseSync(':memory:');
    const { auth, sent } = await setup({ database });
    await requestCode(auth, 'rep@example.com');

    const rows = database.prepare('select value from auth_verification').all() as { value: string }[];
    expect(rows).toHaveLength(1);
    expect(rows[0]!.value).not.toContain(sent[0]!.code);
  });

  it('answers before the email is sent, and reports a failed send', async () => {
    let release!: () => void;
    const pending = new Promise<void>((resolve) => {
      release = resolve;
    });
    const onSendError = vi.fn();
    const { auth } = await setup({
      sendCode: async () => {
        await pending;
        throw new Error('mail down');
      },
      onSendError,
    });

    await expect(auth.api.sendVerificationOTP({ body: { email: 'rep@example.com', type: 'sign-in' } })).resolves.toBeTruthy();
    expect(onSendError).not.toHaveBeenCalled();

    release();
    await tick();
    expect(onSendError).toHaveBeenCalledWith(expect.any(Error), 'rep@example.com');
  });

  it('has no session without a cookie', async () => {
    const { auth } = await setup();
    expect(await signedInUser(auth, new Headers())).toBeNull();
  });

  it('rejects a short secret', () => {
    expect(() =>
      createAuth({ database: new DatabaseSync(':memory:'), secret: 'short', baseURL: BASE_URL, sendCode: async () => {} }),
    ).toThrow(/32 characters/);
  });
});
