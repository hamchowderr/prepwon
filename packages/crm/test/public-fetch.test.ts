import { createServer, type IncomingMessage, request as plain } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';

/** The connection itself goes to a local server; what is sent, followed and refused is the real code's. */
const to = vi.hoisted(() => ({ port: 0 }));
vi.mock('node:https', () => ({
  request: (url: URL, options: { method: string; headers: Record<string, string>; signal: AbortSignal }, done: (res: IncomingMessage) => void) =>
    plain({ host: '127.0.0.1', port: to.port, path: url.pathname, method: options.method, headers: { ...options.headers, 'x-host': url.hostname }, signal: options.signal }, done),
}));
const { publicFetch } = await import('../src/index.ts');

const seen: string[] = [];
const server = createServer((req, res) => {
  const parts: Buffer[] = [];
  req.on('data', (p: Buffer) => parts.push(p));
  req.on('end', () => {
    seen.push(`${req.method} ${req.headers['x-host']}${req.url} ${req.headers.authorization ?? '-'} ${Buffer.concat(parts)}`);
    const moved = { '/old': 'https://www.example.com/new', '/inside': 'https://10.0.0.1/', '/loop': '/loop' }[req.url!];
    if (moved) return res.writeHead(301, { location: moved }).end();
    if (req.url === '/big') return res.end(Buffer.alloc(6_000_000));
    if (req.url === '/empty') return res.writeHead(204).end();
    res.writeHead(200, { 'content-type': 'application/json' }).end('{"ok":true}');
  });
});
beforeAll(async () => {
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  to.port = (server.address() as AddressInfo).port;
});
afterAll(() => void server.close());

it('sends the method, sign-in and body, and reads the answer', async () => {
  const res = await publicFetch('https://example.com/x', { method: 'PUT', headers: { authorization: 'Basic a' }, body: '{"é":1}' });
  expect(await res.json()).toEqual({ ok: true });
  expect(seen.at(-1)).toBe('PUT example.com/x Basic a {"é":1}');
  expect((await publicFetch('https://example.com/empty', { method: 'DELETE' })).status).toBe(204);
});

it('follows a move on a plain read, never into our network or in circles', async () => {
  expect((await publicFetch('https://example.com/old')).status).toBe(200);
  expect(seen.at(-1)).toMatch('GET www.example.com/new');
  await expect(publicFetch('https://example.com/inside')).rejects.toThrow('not a public https address');
  expect((await publicFetch('https://example.com/loop')).status).toBe(301);
});

it('never carries a sign-in to another address', async () => {
  const before = seen.length;
  expect((await publicFetch('https://example.com/old', { headers: { authorization: 'Basic a' } })).status).toBe(301);
  expect(seen).toHaveLength(before + 1);
});

it('stops reading an answer that is too large', async () => {
  await expect(publicFetch('https://example.com/big')).rejects.toThrow('sent too much');
});
