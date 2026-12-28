import { appendFileSync, mkdtempSync, writeFileSync } from 'node:fs';
import type { Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { serve } from '@hono/node-server';
import { betaStore, openControlDb } from '@prepwon/db';
import { Hono } from 'hono';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { removeDir } from '../../../packages/db/test/remove-dir.ts';
import type { PreviewApi } from '../src/api.ts';
import { previewApp } from '../src/app.ts';
import { composioRoutes, exampleAccounts } from '../src/composio.ts';
import { bar, passOn, swapText } from '../src/proxy.ts';

const PUBLIC = 'https://preview.example';
const dir = mkdtempSync(join(tmpdir(), 'prepwon-preview-app-'));
const mailbox = join(dir, 'mailbox.jsonl');
const control = openControlDb({ url: `file:${join(dir, 'control.db')}`, dataDir: join(dir, 'orgs') });
const accounts = exampleAccounts();
let web: Server;
let webUrl = '';

const open = (key?: string) => previewApp({ api: { control } as PreviewApi, accounts, webUrl, apiUrl: webUrl, publicUrl: PUBLIC, mailbox, key }).app;

beforeAll(async () => {
  await control.migrate();
  writeFileSync(mailbox, '');
  const stub = new Hono();
  stub.get('/page', (c) => c.html(`<html><body><a href="${webUrl}/app">Home</a></body></html>`, 200, { 'content-security-policy': "script-src 'nonce-YWJj+/0=' 'strict-dynamic'" }));
  stub.get('/moved', (c) => c.redirect(`${webUrl}/app`));
  stub.post('/echo', async (c) => c.json({ origin: c.req.header('origin'), forwarded: c.req.header('x-forwarded-host') ?? null, body: await c.req.text() }));
  web = serve({ fetch: stub.fetch, port: 0, hostname: '127.0.0.1' }) as Server;
  await new Promise((r) => web.once('listening', r));
  webUrl = `http://127.0.0.1:${(web.address() as { port: number }).port}`;
});

afterAll(async () => {
  web.close();
  control.close();
  await removeDir(dir);
});

describe('the proxy', () => {
  const swap = async (parts: string[], end = '') => {
    const body = new ReadableStream<Uint8Array>({
      start(c) {
        for (const p of parts) c.enqueue(new TextEncoder().encode(p));
        c.close();
      },
    });
    return new Response(body.pipeThrough(swapText('http://127.0.0.1:1', 'https://x.example', end))).text();
  };

  it('swaps an address split over two parts and keeps every other character', async () => {
    expect(await swap(['é a http://127.0', '.0.1:1/app “b” http://127.0.0', '.2'], '!')).toBe('é a https://x.example/app “b” http://127.0.0.2!');
  });

  it('answers pages, redirects and forms as the public address, and adds the Preview box', async () => {
    const page = await passOn(new Request(`${PUBLIC}/page`), webUrl, PUBLIC);
    expect(await page.text()).toBe(`<html><body><a href="${PUBLIC}/app">Home</a></body></html><script src="/preview/bar.js" async nonce="YWJj+/0="></script>`);
    expect(bar(null)).toBe('<script src="/preview/bar.js" async></script>');
    expect(page.headers.get('x-robots-tag')).toContain('noindex');
    expect((await passOn(new Request(`${PUBLIC}/moved`), webUrl, PUBLIC)).headers.get('location')).toBe(`${PUBLIC}/app`);
    const form = await passOn(new Request(`${PUBLIC}/echo`, { method: 'POST', body: 'hi', headers: { origin: PUBLIC, 'x-forwarded-host': 'preview.example' } }), webUrl, PUBLIC);
    // The app sees its own address; the answer is swapped back like any other.
    expect(await form.json()).toEqual({ origin: PUBLIC, forwarded: null, body: 'hi' });
  });
});

describe('the preview’s own pages', () => {
  it('opens only from a link with the key, then remembers it', async () => {
    const app = open('secret');
    expect((await app.request('/')).status).toBe(403);
    expect((await app.request('/?key=wrong')).status).toBe(403);
    expect((await app.request('/preview/health')).status).toBe(200);
    const first = await app.request('/?key=secret');
    expect(first.headers.get('location')).toBe('/');
    const cookie = first.headers.get('set-cookie')!.split(';')[0]!;
    expect(await (await app.request('/', { headers: { cookie } })).text()).toContain('Start As A New User');
  });

  it('shows a new code or waitlisted email only to a walk that began before it', async () => {
    const app = open();
    const state = async (since: string) => (await app.request('/preview/state', { headers: { cookie: `preview_since=${encodeURIComponent(since)}` } })).json();
    const before = new Date(Date.now() - 1_000).toISOString();
    appendFileSync(mailbox, `${JSON.stringify({ email: 'me@mine.test', code: '123456', at: new Date().toISOString() })}\n`);
    expect(await state(before)).toEqual({ code: { email: 'me@mine.test', code: '123456' }, waiting: null });
    expect(await state(new Date(Date.now() + 1_000).toISOString())).toEqual({ code: null, waiting: null });

    await new Promise((r) => setTimeout(r, 5));
    await betaStore(control.client).join('new@mine.test');
    expect(await state(before)).toEqual({ code: null, waiting: 'new@mine.test' });
    const res = await app.request('/preview/approve?email=new%40mine.test', { method: 'POST' });
    expect(res.headers.get('location')).toBe('/sign-in?email=new%40mine.test');
    expect((await betaStore(control.client).get('new@mine.test'))?.status).toBe('approved');
  });

  it('starts a new user signed out', async () => {
    const res = await open().request('/preview/new', { method: 'POST', headers: { cookie: 'session=abc' } });
    expect(res.headers.get('location')).toBe('/sign-in');
    expect(res.headers.getSetCookie().find((c) => c.startsWith('session='))).toMatch(/Max-Age=0/);
  });

  it('names the tool on the connect page, safely, and only links back into the preview', async () => {
    const page = async (tool: string, back: string) => (await open().request(`/preview/connect?${new URLSearchParams({ tool, back })}`)).text();
    expect(await page('<b>Slack</b>', `${PUBLIC}/app/connections?a=1`)).toContain('&#60;b&#62;Slack');
    expect(await page('Slack', `${PUBLIC}/app/connections?a=1`)).toContain('href="/app/connections?a=1"');
    expect(await page('Slack', 'https://elsewhere.example/x')).toContain('href="/"');
    const out = await open().request('/preview/connected?user=o:crm&config=ac_hubspot&back=//elsewhere.example');
    expect(out.headers.get('location')).toBe('/app/connections');
  });
});

it('keeps a connected account until it is disconnected', async () => {
  const app = new Hono();
  composioRoutes(app, accounts, (tool, back) => `${PUBLIC}/preview/connect?${new URLSearchParams({ tool, back })}`);
  const link = await app.request('/api/v3.1/connected_accounts/link', { method: 'POST', body: JSON.stringify({ auth_config_id: 'ac_salesforce', user_id: 'org1:crm', callback_url: 'http://127.0.0.1:1/app/connections?crm=salesforce' }) });
  const to = new URL(((await link.json()) as { redirect_url: string }).redirect_url);
  expect(to.searchParams.get('tool')).toBe('Salesforce');
  await open().request(to.searchParams.get('back')!);
  expect(accounts.has('org1:crm')).toBe(true);
  const list = async () => ((await (await app.request('/api/v3/connected_accounts?user_ids=org1:crm&auth_config_ids=ac_salesforce')).json()) as { items: { id: string }[] }).items;
  const [account] = await list();
  await app.request(`/api/v3/connected_accounts/${account!.id}`, { method: 'DELETE' });
  expect(await list()).toEqual([]);
});
