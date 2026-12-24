import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { serve } from '@hono/node-server';

import { openApi } from './api.ts';
import { previewApp } from './app.ts';
import { composioEnv, composioRoutes, exampleAccounts } from './composio.ts';
import { EXAMPLE_USER, fillWaitlist } from './seed.ts';

const freePort = () =>
  new Promise<number>((done, reject) => {
    const s = createServer().once('error', reject);
    s.listen(0, '127.0.0.1', () => {
      const { port } = s.address() as { port: number };
      s.close(() => done(port));
    });
  });

const port = Number(process.env.PORT || 3000);
const publicUrl = (process.env.PUBLIC_URL || `http://localhost:${port}`).replace(/\/+$/, '');
const webDir = resolve(process.env.PREVIEW_WEB_DIR || '../web/.next/standalone/apps/web');
// Everything the preview saves is made up, so each start begins empty.
const dataDir = mkdtempSync(join(tmpdir(), 'prepwon-preview-'));
const authSecret = randomBytes(32).toString('hex');
const mailbox = join(dataDir, 'mailbox.jsonl');

const accounts = exampleAccounts();
const api = await openApi({ dataDir, authSecret, publicUrl, researchMs: 6_000 }, accounts);
composioRoutes(api.app, accounts, api.connectUrl);
const [apiPort, webPort] = [await freePort(), await freePort()];
api.listen(apiPort);
const apiUrl = `http://127.0.0.1:${apiPort}`;
const webUrl = `http://127.0.0.1:${webPort}`;

const web = spawn(process.execPath, ['server.js'], {
  cwd: webDir,
  stdio: 'inherit',
  // Only what is listed here: none of the host's own settings or keys reach the app.
  env: {
    PATH: process.env.PATH,
    NODE_ENV: 'production',
    PORT: String(webPort),
    HOSTNAME: '127.0.0.1',
    BETTER_AUTH_URL: webUrl,
    BETTER_AUTH_SECRET: authSecret,
    PREPWON_CONTROL_DB_URL: `file:${join(dataDir, 'control.db')}`,
    PREPWON_DATA_DIR: join(dataDir, 'orgs'),
    PREPWON_TEST_MAILBOX: mailbox,
    PREPWON_API_URL: apiUrl,
    GRAVATAR_URL: apiUrl,
    SITE_ICON_URL: apiUrl,
    PREPWON_SIGN_UPS: 'waitlist',
    PREPWON_ADMIN_EMAILS: EXAMPLE_USER.email,
    // Every visitor signs in as the one example user.
    PREPWON_CODES_PER_HOUR: '10000',
    ...composioEnv(apiUrl),
  },
});
const stop = (code: number) => {
  web.kill();
  rmSync(dataDir, { recursive: true, force: true });
  process.exit(code);
};
web.once('exit', () => stop(1));
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.once(signal, () => stop(0));

for (let tries = 0; ; tries++) {
  if (await fetch(`${webUrl}/sign-in`).then((r) => r.ok, () => false)) break;
  if (tries > 150) stop(1);
  await new Promise((r) => setTimeout(r, 200));
}

const { app, filled, signIn } = previewApp({ api, accounts, webUrl, apiUrl, publicUrl, mailbox, key: process.env.PREVIEW_KEY });
// The first sign-in makes Better Auth's tables, which the example company's people are written to.
await signIn();
await fillWaitlist(api);
await filled();
serve({ fetch: app.fetch, port, hostname: '0.0.0.0' });
console.log(`[PREVIEW] Ready at ${publicUrl}`);
