import { createHash, timingSafeEqual } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { betaStore } from '@prepwon/db';
import { CALENDAR_CALLBACK_PATH } from '@prepwon/server/src/calendar/oauth.ts';
import { type Context, Hono } from 'hono';
import { getCookie, setCookie } from 'hono/cookie';

import type { PreviewApi } from './api.ts';
import type { ExampleAccounts } from './composio.ts';
import { barScript, connectPage, startPage } from './pages.ts';
import { passOn } from './proxy.ts';
import { EXAMPLE_USER, fillExample, startLive } from './seed.ts';

export interface PreviewApp {
  api: PreviewApi;
  accounts: ExampleAccounts;
  /** The web app's and the API server's addresses on this machine. */
  webUrl: string;
  apiUrl: string;
  publicUrl: string;
  /** The file the web app writes its emails to. */
  mailbox: string;
  /** When set, only a link that carries it (`?key=`) opens the preview. */
  key?: string;
}

/** An example company older than this is made again, so its dates stay near today. */
const STALE_MS = 12 * 3_600_000;
/** How long a code or a waitlist sign-up shows in the Preview box. */
const NEWS_MS = 15 * 60_000;
const KEY_COOKIE = 'preview_key';
/** When this visitor's walk through sign-up began: codes from before it belong to someone else. */
const SINCE_COOKIE = 'preview_since';

const sha256 = (v: string) => createHash('sha256').update(v).digest();

/** One address for the whole preview: its own pages, and everything else passed to the web app. */
export function previewApp({ api, accounts, webUrl, apiUrl, publicUrl, mailbox, key }: PreviewApp) {
  let example: { orgId: string; at: number } | null = null;
  let filling: Promise<{ orgId: string; at: number }> | null = null;

  /** The example company: made once and kept, unless it is old or `fresh` asks for a new one. */
  async function filled(fresh = false) {
    if (example && !fresh && Date.now() - example.at < STALE_MS) {
      await startLive(api, example.orgId);
      return example;
    }
    filling ??= fillExample(api, accounts)
      .then(({ orgId }) => (example = { orgId, at: Date.now() }))
      .finally(() => {
        filling = null;
      });
    return filling;
  }

  const mail = async () =>
    (await readFile(mailbox, 'utf8').catch(() => ''))
      .split('\n')
      .filter(Boolean)
      .map((l) => JSON.parse(l) as { email: string; code?: string; at: string });

  const auth = (path: string, body: object) =>
    passOn(new Request(`${webUrl}/api/auth/${path}`, { method: 'POST', headers: { 'content-type': 'application/json', origin: webUrl }, body: JSON.stringify(body) }), webUrl, publicUrl);

  let last: Promise<unknown> = Promise.resolve();
  /** Signs the example user in, one visitor at a time: a new code replaces the one before it. */
  function signIn(): Promise<string[]> {
    const mine = last.then(signInOnce);
    last = mine.catch(() => {});
    return mine;
  }

  /** The real sign-in, with the code from the mailbox. Returns the cookies. */
  async function signInOnce(): Promise<string[]> {
    const { email } = EXAMPLE_USER;
    const codes = async () => (await mail()).filter((m) => m.email === email && m.code);
    const before = (await codes()).length;
    const sent = await auth('email-otp/send-verification-otp', { email, type: 'sign-in' });
    if (!sent.ok) throw new Error(`No sign-in code: ${sent.status} ${await sent.text()}`);
    // The email goes out after the answer.
    let code: string | undefined;
    for (let tries = 0; !code && tries < 100; tries++) {
      code = (await codes())[before]?.code;
      if (!code) await new Promise((r) => setTimeout(r, 50));
    }
    const res = await auth('sign-in/email-otp', { email, otp: code });
    if (!res.ok) throw new Error(`Sign-in failed: ${res.status} ${await res.text()}`);
    return res.headers.getSetCookie();
  }

  /** Ends whoever was signed in: every cookie but the preview's own. */
  const signOut = (c: Context) => {
    for (const name of Object.keys(getCookie(c))) if (name !== KEY_COOKIE) setCookie(c, name, '', { path: '/', maxAge: 0 });
  };

  const app = new Hono();
  app.onError((error, c) => {
    console.error(`[PREVIEW] ${c.req.method} ${c.req.path}: ${error.message}`);
    return c.text('Something went wrong in the preview. Go back and try again.', 500);
  });
  app.get('/preview/health', (c) => c.text('ok'));
  if (key) {
    const wanted = sha256(key);
    const opens = (given: string | undefined) => Boolean(given) && timingSafeEqual(sha256(given!), wanted);
    app.use(async (c, next) => {
      const given = c.req.query('key');
      if (opens(given)) {
        setCookie(c, KEY_COOKIE, given!, { path: '/', httpOnly: true, sameSite: 'Lax', secure: publicUrl.startsWith('https:'), maxAge: 90 * 86_400 });
        const url = new URL(c.req.url);
        url.searchParams.delete('key');
        return c.redirect(`${url.pathname}${url.search}`);
      }
      if (!opens(getCookie(c, KEY_COOKIE))) return c.text('This preview opens from its own link.', 403);
      await next();
    });
  }

  app.get('/', (c) => c.html(startPage()));
  app.get('/preview/bar.js', (c) => c.body(barScript(), 200, { 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'no-cache' }));
  app.get('/preview/state', async (c) => {
    const recent = new Date(Date.now() - NEWS_MS).toISOString();
    const began = getCookie(c, SINCE_COOKIE) ?? '';
    const since = began > recent ? began : recent;
    const code = (await mail()).findLast((m) => m.code && m.at > since && m.email !== EXAMPLE_USER.email);
    const [waiting] = (await betaStore(api.control.client).list('waiting')).filter((s) => s.createdAt > since && !s.email.endsWith('.example'));
    // Whichever came last is what the person is waiting for.
    const isWaiting = waiting && (!code || waiting.createdAt > code.at);
    return c.json({ code: code && !isWaiting ? { email: code.email, code: code.code } : null, waiting: isWaiting ? waiting.email : null });
  });
  app.post('/preview/new', (c) => {
    signOut(c);
    setCookie(c, SINCE_COOKIE, new Date().toISOString(), { path: '/', sameSite: 'Lax' });
    return c.redirect('/sign-in', 303);
  });
  app.post('/preview/approve', async (c) => {
    const email = c.req.query('email') ?? '';
    await betaStore(api.control.client).approve(email, EXAMPLE_USER.email);
    return c.redirect(`/sign-in?${new URLSearchParams({ email })}`, 303);
  });
  app.post('/preview/filled', async (c) => {
    await filled(c.req.query('fresh') === '1');
    signOut(c);
    for (const cookie of await signIn()) c.header('set-cookie', cookie, { append: true });
    return c.redirect('/app', 303);
  });
  app.get('/preview/connect', (c) => {
    const back = c.req.query('back') ?? '/';
    const safe = new URL(back, publicUrl);
    return c.html(connectPage((c.req.query('tool') ?? 'This Tool').slice(0, 40), safe.origin === new URL(publicUrl).origin ? `${safe.pathname}${safe.search}` : '/'));
  });
  // Composio's own page would send the person back once their account is connected.
  app.get('/preview/connected', (c) => {
    accounts.add(c.req.query('user') ?? '', c.req.query('config') ?? '');
    const back = c.req.query('back') ?? '/app/connections';
    return c.redirect(/^\/(?!\/)/.test(back) ? back : '/app/connections');
  });
  app.all(CALENDAR_CALLBACK_PATH, (c) => passOn(c.req.raw, apiUrl, publicUrl));
  app.all('*', (c) => passOn(c.req.raw, webUrl, publicUrl));

  return { app, filled, signIn };
}
