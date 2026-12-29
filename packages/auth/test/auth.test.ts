import { DatabaseSync } from 'node:sqlite';

import { describe, expect, it, vi } from 'vitest';

import { type AuthOptions, BETA_WAITLIST, CODES_PER_HOUR, createAuth, hasDesktopApp, migrateAuth, signedInUser, TOO_MANY_CODES } from '../src/index.ts';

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

  it('knows a user signed in to the desktop app, from any browser of theirs', async () => {
    const { auth, sent } = await setup();
    const signIn = async (email: string, browser: string) => {
      await requestCode(auth, email);
      const headers = new Headers({ 'user-agent': browser });
      const res = await auth.api.signInEmailOTP({ body: { email, otp: sent.at(-1)!.code }, headers, asResponse: true });
      return new Headers({ cookie: res.headers.get('set-cookie')!.split(';')[0]! });
    };
    const chrome = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/144.0.0.0 Safari/537.36';
    const has = async (headers: Headers) => hasDesktopApp(auth, (await signedInUser(auth, headers))!.id);
    const browser = await signIn('rep@example.com', chrome);
    expect(await has(browser)).toBe(false);
    const app = await signIn('rep@example.com', chrome.replace('Safari', 'Electron/45.8.2 Safari'));
    expect(await has(app)).toBe(true);
    expect(await has(browser)).toBe(true);
    expect(await has(await signIn('other@example.com', chrome))).toBe(false);
    // Weeks later the sign-ins still hold, and so does the answer.
    vi.useFakeTimers({ now: Date.now() + 14 * 24 * 60 * 60 * 1000, toFake: ['Date'] });
    try {
      expect(await signedInUser(auth, browser)).not.toBeNull();
      expect(await has(browser)).toBe(true);
    } finally {
      vi.useRealTimers();
    }
    // Signed out of the app, it no longer counts.
    await auth.api.signOut({ headers: app });
    expect(await has(browser)).toBe(false);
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

describe('sign-in code limit', () => {
  const ask = async (auth: ReturnType<typeof createAuth>, email: string) => {
    const res = await auth.handler(
      new Request(`${BASE_URL}/api/auth/email-otp/send-verification-otp`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin: BASE_URL },
        body: JSON.stringify({ email, type: 'sign-in' }),
      }),
    );
    await tick();
    return res;
  };

  it('stops after five codes in an hour to one email, however it is typed, and leaves others alone', async () => {
    const { auth, sent } = await setup();
    for (let i = 0; i < CODES_PER_HOUR; i++) {
      expect((await ask(auth, i % 2 ? 'Rep@Example.com' : 'rep@example.com')).status).toBe(200);
    }
    const res = await ask(auth, 'REP@example.com');
    expect(res.status).toBe(429);
    expect(await res.json()).toMatchObject({ code: TOO_MANY_CODES });
    expect(sent).toHaveLength(CODES_PER_HOUR);

    expect((await ask(auth, 'other@example.com')).status).toBe(200);
  });

  it('takes another number of codes an hour', async () => {
    const { auth } = await setup({ codesPerHour: 1 });
    expect((await ask(auth, 'rep@example.com')).status).toBe(200);
    expect((await ask(auth, 'rep@example.com')).status).toBe(429);
  });

  it('keeps the newest code working after the limit', async () => {
    const { auth, sent } = await setup();
    for (let i = 0; i <= CODES_PER_HOUR; i++) await ask(auth, 'rep@example.com');
    const res = await auth.api.signInEmailOTP({ body: { email: 'rep@example.com', otp: sent.at(-1)!.code }, asResponse: true });
    expect(res.status).toBe(200);
  });

  it('allows codes again after an hour', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      const { auth } = await setup();
      for (let i = 0; i < CODES_PER_HOUR; i++) await ask(auth, 'rep@example.com');
      expect((await ask(auth, 'rep@example.com')).status).toBe(429);
      vi.setSystemTime(Date.now() + 3601 * 1000);
      expect((await ask(auth, 'rep@example.com')).status).toBe(200);
    } finally {
      vi.useRealTimers();
    }
  });

  it('keeps sending a refused new email to the waitlist, not to the limit', async () => {
    const { auth } = await setup({ canSignIn: async () => false });
    for (let i = 0; i <= CODES_PER_HOUR; i++) {
      expect(await (await ask(auth, 'new@example.com')).json()).toMatchObject({ code: BETA_WAITLIST });
    }
  });
});

describe('closed beta', () => {
  const onlyApproved = (approved: string[]) => async (email: string) => approved.includes(email);

  it('refuses a code to a new email the check rejects, and sends none', async () => {
    const { auth, sent } = await setup({ canSignIn: onlyApproved([]) });
    const res = await auth.handler(
      new Request(`${BASE_URL}/api/auth/email-otp/send-verification-otp`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin: BASE_URL },
        body: JSON.stringify({ email: 'Stranger@Example.com', type: 'sign-in' }),
      }),
    );
    await tick();
    expect(res.status).toBe(403);
    expect(await res.json()).toMatchObject({ code: BETA_WAITLIST });
    expect(sent).toHaveLength(0);
  });

  it('lets an approved new email sign up, checking it lower-cased', async () => {
    const seen: string[] = [];
    const { auth, sent } = await setup({
      canSignIn: async (email) => {
        seen.push(email);
        return email === 'rep@example.com';
      },
    });
    await requestCode(auth, 'Rep@Example.com');
    expect(seen).toContain('rep@example.com');
    const res = await auth.api.signInEmailOTP({ body: { email: 'rep@example.com', otp: sent[0]!.code }, asResponse: true });
    expect(res.status).toBe(200);
  });

  it('always lets an existing account sign in', async () => {
    let open = true;
    const { auth, sent } = await setup({ canSignIn: async () => open });
    await requestCode(auth, 'rep@example.com');
    await auth.api.signInEmailOTP({ body: { email: 'rep@example.com', otp: sent[0]!.code } });

    open = false;
    await requestCode(auth, 'rep@example.com');
    expect(sent).toHaveLength(2);
    const res = await auth.api.signInEmailOTP({ body: { email: 'rep@example.com', otp: sent[1]!.code }, asResponse: true });
    expect(res.status).toBe(200);
  });

  it('makes no account if the check says no after the code was sent', async () => {
    let open = true;
    const { auth, sent } = await setup({ canSignIn: async () => open });
    await requestCode(auth, 'rep@example.com');
    open = false;
    await expect(auth.api.signInEmailOTP({ body: { email: 'rep@example.com', otp: sent[0]!.code } })).rejects.toMatchObject({
      body: { code: BETA_WAITLIST },
    });
  });
});
