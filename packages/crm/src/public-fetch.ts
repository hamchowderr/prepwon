import type { LookupAddress } from 'node:dns';
import { lookup } from 'node:dns';
import { request, type RequestOptions } from 'node:https';
import { BlockList, isIP } from 'node:net';

/** Requests to an address someone typed in: https only, and never to this machine or its network. */

const inside = new BlockList();
for (const [net, bits] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['224.0.0.0', 3]] as const)
  inside.addSubnet(net, bits, 'ipv4');
for (const [net, bits] of [['::', 96], ['64:ff9b::', 96], ['fc00::', 7], ['fe80::', 10], ['ff00::', 8]] as const) inside.addSubnet(net, bits, 'ipv6');

/** Whether an address is on the open internet, not this machine or its network. */
export const isPublicAddress = (address: string): boolean => {
  const family = isIP(address);
  // An IPv4 address written as IPv6 has no place in a public record.
  return family !== 0 && !/^::ffff:/i.test(address) && !inside.check(address, family === 6 ? 'ipv6' : 'ipv4');
};

/** Name lookup that refuses names pointing inside our own network, so a website cannot aim this server at itself. */
export const publicLookup: NonNullable<RequestOptions['lookup']> = (hostname, options, done) => {
  lookup(hostname, { ...options, all: true }, (error, found: LookupAddress[]) => {
    const first = found?.[0];
    if (error || !first) return done(error ?? new Error(`No address for ${hostname}`), '', 0);
    if (!found.every((a) => isPublicAddress(a.address))) return done(new Error(`${hostname} is not a public address`), '', 0);
    if (options.all) return done(null, found);
    done(null, first.address, first.family);
  });
};

/** Whether a URL may be asked at all: https, and not an inside address written as a number. Names are checked by `publicLookup`. */
export function isPublicUrl(url: URL): boolean {
  const host = url.hostname.replace(/^\[|\]$/g, '');
  return url.protocol === 'https:' && (!isIP(host) || isPublicAddress(host));
}

const MAX_BYTES = 5_000_000;
const WAIT_MS = 10_000;

/** `fetch` for such an address. Redirects are followed only on a read that carries no sign-in, at most three. */
export const publicFetch: typeof fetch = (input, init) => send(new URL(input instanceof Request ? input.url : input), init, 3);

function send(url: URL, init: RequestInit | undefined, hops: number): Promise<Response> {
  if (!isPublicUrl(url)) return Promise.reject(new Error(`${url.hostname} is not a public https address`));
  const method = init?.method ?? 'GET';
  const headers = new Headers(init?.headers);
  if (!headers.has('accept')) headers.set('accept', 'application/json');
  if (!headers.has('user-agent')) headers.set('user-agent', 'Prepwon');
  const body = init?.body == null ? undefined : Buffer.from(String(init.body));
  if (body) headers.set('content-length', String(body.length));
  const mayFollow = method === 'GET' && !headers.has('authorization') && hops > 0;
  return new Promise((resolve, reject) => {
    const signal = AbortSignal.any([AbortSignal.timeout(WAIT_MS), ...(init?.signal ? [init.signal] : [])]);
    const req = request(url, { method, headers: Object.fromEntries(headers), lookup: publicLookup, signal }, (res) => {
      const status = res.statusCode ?? 0;
      const to = res.headers.location;
      if (status >= 300 && status < 400 && to && mayFollow && URL.canParse(to, url)) {
        res.destroy();
        return resolve(send(new URL(to, url), init, hops - 1));
      }
      const parts: Buffer[] = [];
      let size = 0;
      res.on('data', (part: Buffer) => {
        size += part.length;
        if (size > MAX_BYTES) return void res.destroy(new Error(`${url.hostname} sent too much`));
        parts.push(part);
      });
      res.on('end', () => {
        const empty = status === 204 || status === 304;
        resolve(new Response(empty ? null : Buffer.concat(parts), { status, headers: { 'content-type': res.headers['content-type'] ?? '' } }));
      });
      res.on('error', reject);
    });
    req.on('error', reject);
    req.end(body);
  });
}
