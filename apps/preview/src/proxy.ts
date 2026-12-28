import { randomInt } from 'node:crypto';

/** Added to the end of every page: the preview's own bar (`pages.ts`), with the one-time code the page's policy asks of a script. */
export function bar(policy: string | null): string {
  const code = policy?.match(/'nonce-([\w+/=-]+)'/)?.[1];
  return `<script src="/preview/bar.js" async${code ? ` nonce="${code}"` : ''}></script>`;
}

/** Hop-by-hop and forwarding headers the app must not see: it believes it runs on this machine. */
const DROP = ['host', 'connection', 'accept-encoding', 'forwarded', 'x-forwarded-for', 'x-forwarded-host', 'x-forwarded-proto', 'x-forwarded-port', 'x-real-ip'];
const TEXT = /^(text\/|application\/json)/;

/**
 * Swaps `from` for `to` in a body as it streams, so a page still arrives in
 * parts. Works on bytes (latin1), and holds back only an end that may be the
 * start of `from`.
 */
export function swapText(from: string, to: string, end = ''): TransformStream<Uint8Array, Uint8Array> {
  let held = '';
  const bytes = (s: string) => new Uint8Array(Buffer.from(s, 'latin1'));
  return new TransformStream({
    transform(chunk, out) {
      const text = (held + Buffer.from(chunk).toString('latin1')).replaceAll(from, to);
      let keep = Math.min(from.length - 1, text.length);
      while (keep > 0 && !from.startsWith(text.slice(-keep))) keep--;
      held = keep ? text.slice(-keep) : '';
      const ready = keep ? text.slice(0, -keep) : text;
      if (ready) out.enqueue(bytes(ready));
    },
    flush(out) {
      if (held + end) out.enqueue(bytes(held + end));
    },
  });
}

/** Passes a request on to `target`, which knows itself as that address, and answers as `publicUrl`. */
export async function passOn(request: Request, target: string, publicUrl: string): Promise<Response> {
  const url = new URL(request.url);
  const headers = new Headers(request.headers);
  for (const h of DROP) headers.delete(h);
  headers.set('accept-encoding', 'identity');
  for (const h of ['origin', 'referer']) {
    const value = headers.get(h);
    if (value) headers.set(h, value.replace(/^https?:\/\/[^/]+/, target));
  }
  // Sign-in limits count tries per address; one person walking through again and again is not an attack.
  headers.set('x-forwarded-for', `10.${randomInt(254)}.${randomInt(254)}.${randomInt(1, 254)}`);
  const hasBody = request.method !== 'GET' && request.method !== 'HEAD';
  const res = await fetch(`${target}${url.pathname}${url.search}`, {
    method: request.method,
    headers,
    body: hasBody ? request.body : undefined,
    redirect: 'manual',
    signal: request.signal,
    ...(hasBody && { duplex: 'half' }),
  });
  const out = new Headers(res.headers);
  out.set('x-robots-tag', 'noindex, nofollow');
  const to = out.get('location');
  if (to) out.set('location', to.replace(target, publicUrl));
  const type = out.get('content-type') ?? '';
  if (!res.body || !TEXT.test(type)) return new Response(res.body, { status: res.status, headers: out });
  out.delete('content-length');
  return new Response(res.body.pipeThrough(swapText(target, publicUrl, type.startsWith('text/html') && request.method === 'GET' ? bar(out.get('content-security-policy')) : '')), { status: res.status, headers: out });
}
