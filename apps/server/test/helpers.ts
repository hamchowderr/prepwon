import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach } from 'vitest';

import { openServer, type Server, type ServerExtras } from '../src/server.ts';

export const SECRET = 'test-secret-that-is-at-least-32-characters-long';
export const PUBLIC_URL = 'http://localhost:4111';

const opened: Server[] = [];
afterEach(() => {
  for (const s of opened.splice(0)) s.control.close();
});

/**
 * Deletes a temporary folder that held libSQL databases. libsql 0.5.29 keeps a closed
 * database's file open until its prepared statements are garbage-collected, and Windows
 * cannot delete an open file. Each try collects garbage (the test workers run with
 * --expose-gc) and yields, so the statements' finalizers run and release the file.
 * Upstream: tursodatabase/libsql-js#228, fixed by #236 in 0.6.0 pre-releases only; drop this
 * once @libsql/client depends on a stable libsql with that fix.
 */
export async function removeDir(dir: string): Promise<void> {
  for (let attempt = 1; ; attempt++) {
    (globalThis as { gc?: () => void }).gc?.();
    await new Promise((resolve) => setTimeout(resolve, 10));
    try {
      return rmSync(dir, { recursive: true, force: true });
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (attempt >= 200 || (code !== 'EBUSY' && code !== 'EPERM')) throw error;
    }
  }
}

/** A temporary folder, removed after the test. */
export function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'prepwon-server-'));
  afterEach(() => removeDir(dir));
  return dir;
}

/** A server on temp files, with every sign-in code captured instead of sent. */
export async function testServer(extra: ServerExtras = {}) {
  const dir = tempDir();
  const sent: { email: string; code: string }[] = [];
  const server = await openServer(
    {
      controlUrl: `file:${join(dir, 'nested', 'control.db')}`,
      dataDir: join(dir, 'orgs'),
      authSecret: SECRET,
      publicUrl: PUBLIC_URL,
    },
    async (email, code) => {
      sent.push({ email, code });
    },
    extra,
  );
  opened.push(server);
  return { ...server, sent, dir };
}

export const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

/** Signs a user in with an email code and returns their session cookie and id; `name` sets their display name. */
export async function signIn(server: Awaited<ReturnType<typeof testServer>>, email: string, name?: string) {
  const req = (path: string, body: unknown) =>
    new Request(`${PUBLIC_URL}${path}`, { method: 'POST', headers: { 'content-type': 'application/json', origin: PUBLIC_URL }, body: JSON.stringify(body) });
  await server.handlers.auth(req('/api/auth/email-otp/send-verification-otp', { email, type: 'sign-in' }));
  await tick();
  const code = server.sent.filter((s) => s.email === email).at(-1)!.code;
  const res = await server.handlers.auth(req('/api/auth/sign-in/email-otp', { email, otp: code }));
  const cookie = res.headers.get('set-cookie')!.split(';')[0]!;
  const session = (await (await server.handlers.auth(new Request(`${PUBLIC_URL}/api/auth/get-session`, { headers: { cookie } }))).json()) as { user: { id: string } };
  if (name) await server.control.client.execute({ sql: 'UPDATE auth_user SET name = ? WHERE id = ?', args: [name, session.user.id] });
  return { cookie, userId: session.user.id };
}
