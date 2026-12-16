import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach } from 'vitest';

import type { ServerDeps } from '../src/app.ts';
import { openServer, type Server } from '../src/server.ts';

export const SECRET = 'test-secret-that-is-at-least-32-characters-long';
export const PUBLIC_URL = 'http://localhost:4111';

const opened: Server[] = [];
afterEach(() => {
  for (const s of opened.splice(0)) s.control.close();
});

/** A temporary folder, removed after the test. */
export function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'prepwon-server-'));
  afterEach(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

/** A server on temp files, with every sign-in code captured instead of sent. */
export async function testServer(extra: Pick<ServerDeps, 'onBooking' | 'draftCompany'> = {}) {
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
