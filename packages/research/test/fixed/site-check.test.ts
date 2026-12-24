/**
 * The site check: which links lead to booking or contact, what opening each one
 * says, and the phone speed lines. Speed answers replay recorded responses in
 * `test/fixtures/site-check/` (the Chrome UX one recorded through Firecrawl and
 * renamed; the PageSpeed one in the API's documented shape). Links are opened
 * against a local server, never the internet.
 */
import { createServer, type IncomingMessage, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { checkSite, cruxLine, linkState, pickActionLinks } from '../../src/fixed/site-check.ts';
import { pageSpeedMobile, probeLink, type LinkResult, type Page, type Sources } from '../../src/fixed/sources.ts';
import crux from '../fixtures/site-check/crux-phone.json';
import psi from '../fixtures/site-check/pagespeed-mobile.json';

const HOME = 'https://www.example-roofing.com/';

const pages: Page[] = [
  {
    url: HOME,
    title: 'Example Roofing',
    markdown: [
      '[![logo](https://www.example-roofing.com/logo.png)](https://www.example-roofing.com/)',
      '[**Book Now**](/book) [Get A Free Estimate](https://www.example-roofing.com/free-estimate)',
      '[Schedule online](https://calendly.com/example-roofing/inspection)',
      'Call [(217) 555-0100](tel:+12175550100) or [email us](mailto:office@example-roofing.com)',
      '[How long does a roof last?](https://www.example-roofing.com/blog/roof-life)',
      '[Facebook](https://facebook.com/exampleroofing)',
    ].join('\n'),
  },
  { url: `${HOME}contact`, title: 'Contact', markdown: 'Fill in the form below.\n\n[Book Now](https://www.example-roofing.com/book#top)\n\n[Contact Us](/contact-us)' },
];

describe('pickActionLinks', () => {
  it('keeps booking, quote, scheduler, phone and email links once each, and nothing else', () => {
    expect(pickActionLinks(pages)).toEqual([
      { text: 'Book Now', url: `${HOME}book`, page: HOME },
      { text: 'Get A Free Estimate', url: `${HOME}free-estimate`, page: HOME },
      { text: 'Schedule online', url: 'https://calendly.com/example-roofing/inspection', page: HOME },
      { text: '(217) 555-0100', url: 'tel:+12175550100', page: HOME },
      { text: 'email us', url: 'mailto:office@example-roofing.com', page: HOME },
      { text: 'Contact Us', url: `${HOME}contact-us`, page: `${HOME}contact` },
    ]);
  });

  it('stops at the limit', () => {
    expect(pickActionLinks(pages, 2)).toHaveLength(2);
  });
});

describe('linkState', () => {
  it('calls a link dead only when it is gone, not when a site refuses robots', () => {
    expect(linkState({ status: 200 })).toBe('works');
    expect(linkState({ status: 404 })).toBe('dead');
    expect(linkState({ status: 500 })).toBe('dead');
    expect(linkState({ status: null, error: 'dns' })).toBe('dead');
    expect(linkState({ status: 403 })).toBe('blocked');
    expect(linkState({ status: 429 })).toBe('blocked');
    expect(linkState({ status: null, error: 'timeout' })).toBe('no answer');
  });
});

/** Sources that answer the link checks from `answers` and the speed from the recordings. */
function sources(answers: Record<string, LinkResult>, speed = true): Sources & { opened: string[] } {
  const opened: string[] = [];
  return {
    opened,
    map: async () => [],
    scrape: async () => null,
    search: async () => [],
    run: async (provider, capability) => (speed && `${provider} ${capability}` === 'crux vitals/current' ? crux : null),
    probe: async (url) => (opened.push(url), answers[url] ?? { status: 200 }),
    phoneSpeed: async (url) => (speed ? { url, score: 42, lcpMs: 5123.4, tbtMs: 812.2, cls: 0.087 } : null),
  };
}

describe('checkSite', () => {
  it('opens every web link, lists each result, and leads with a dead one', async () => {
    const s = sources({ [`${HOME}book`]: { status: 404 }, 'https://calendly.com/example-roofing/inspection': { status: 403 } });
    const r = await checkSite(HOME, pages, s);
    // Phone and email links are listed but never opened.
    expect(s.opened).toEqual([`${HOME}book`, `${HOME}free-estimate`, 'https://calendly.com/example-roofing/inspection', `${HOME}contact-us`]);
    const links = r.measured.find((m) => m.field === 'site_links')!;
    expect(links.value).toEqual([
      'Checked 6 booking and contact links: 2 working, 1 dead, 1 blocked, 2 not opened',
      `"Book Now" goes to ${HOME}book and is dead (answered 404)`,
      `"Get A Free Estimate" goes to ${HOME}free-estimate and works (answered 200)`,
      '"Schedule online" goes to https://calendly.com/example-roofing/inspection and refused the automated check, open it by hand (answered 403)',
      '"(217) 555-0100" is a phone link (+12175550100), not opened',
      '"email us" is an email link (office@example-roofing.com), not opened',
      `"Contact Us" goes to ${HOME}contact-us and works (answered 200)`,
    ]);
    // The dead link is the fact's source, and its quote is in that link's doc.
    expect(links.url).toBe(`${HOME}book`);
    const doc = r.docs.find((d) => d.url === links.url)!;
    expect(doc.kind).toBe('site');
    expect(doc.text).toContain(links.quote);
    expect(r.docs.filter((d) => d.title.startsWith('Link check:'))).toHaveLength(6);
  });

  it('measures the home page on a phone, with Google’s attribution on the field data', async () => {
    const r = await checkSite(HOME, pages, sources({}));
    const speed = r.measured.find((m) => m.field === 'site_speed')!;
    expect(speed.value).toEqual([
      'Google PageSpeed Insights, mobile test of https://www.example-roofing.com/: performance score 42 of 100; main content shows at 5.1 s; the page is blocked for 812 ms while loading; layout shift 0.087',
      'Real Chrome users on phones, 2026-11-18 to 2026-12-15: main content shows at 3.0 s (needs improvement); layout shift 0 (good); response to taps 171 ms (good); does not pass Core Web Vitals. Chrome UX Report data by Google, licensed under CC BY 4.0.',
    ]);
    expect(speed.url).toBe('https://pagespeed.web.dev/analysis?url=https%3A%2F%2Fwww.example-roofing.com%2F&form_factor=mobile');
    expect(r.docs.find((d) => d.url === 'https://developer.chrome.com/docs/crux')!.text).toContain('licensed under CC BY 4.0');
  });

  it('says what could not be checked instead of guessing', async () => {
    const r = await checkSite(HOME, [{ url: HOME, title: 'Home', markdown: 'No links here.' }], sources({}, false));
    expect(r.measured).toEqual([]);
    expect(r.checked).toEqual(['Booking and contact links: none found on the pages read', 'Mobile speed: could not be measured this time']);
  });

  it('gives no Chrome UX line when the site has too little traffic for field data', () => {
    expect(cruxLine({ metrics: [] })).toBeNull();
  });
});

describe('probeLink', () => {
  const seen: { method: string; url: string; body: number }[] = [];
  let server: Server;
  let base = '';

  beforeAll(async () => {
    server = createServer((req: IncomingMessage, res) => {
      let body = 0;
      req.on('data', (c: Buffer) => (body += c.length));
      req.on('end', () => {
        seen.push({ method: req.method!, url: req.url!, body });
        if (req.url === '/book') return void res.writeHead(301, { location: '/book/' }).end();
        if (req.url === '/book/') return void res.writeHead(200).end('<form method="post" action="/submit"><input name="email"></form>');
        if (req.url === '/no-head' && req.method === 'HEAD') return void res.writeHead(405).end();
        if (req.url === '/no-head') return void res.writeHead(200).end('ok');
        if (req.url === '/inside') return void res.writeHead(302, { location: 'http://10.0.0.1/' }).end();
        if (req.url === '/loop') return void res.writeHead(302, { location: '/loop' }).end();
        if (req.url === '/slow') return void setTimeout(() => res.writeHead(200).end(), 500);
        res.writeHead(404).end();
      });
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));

  /** The test server is on this machine, which a real check never opens. */
  const local = { allow: (address: string) => address === '127.0.0.1' };

  it('never opens our own network: not by number, by name or by redirect', async () => {
    const failed = { status: null, error: 'failed' };
    const port = new URL(base).port;
    for (const url of [`${base}/book`, `http://localhost:${port}/book`, `http://[::1]:${port}/book`, `http://2130706433:${port}/book`, 'http://169.254.169.254/latest', 'file:///etc/hostname']) expect([url, await probeLink(url)]).toEqual([url, failed]);
    expect(seen).toEqual([]);
    expect(await probeLink(`${base}/inside`, local)).toEqual(failed);
  });

  it('follows redirects, falls back to GET, times out, and never sends a form', async () => {
    expect(await probeLink(`${base}/book`, local)).toEqual({ status: 200 });
    expect(await probeLink(`${base}/no-head`, local)).toEqual({ status: 200 });
    expect(await probeLink(`${base}/gone`, local)).toEqual({ status: 404 });
    expect(await probeLink(`${base}/slow`, { ...local, timeoutMs: 100 })).toEqual({ status: null, error: 'timeout' });
    expect(await probeLink('http://no-such-host.invalid/')).toMatchObject({ status: null });
    expect(await probeLink(`${base}/loop`, local)).toEqual({ status: null, error: 'failed' });
    // Only HEAD and GET, with no body: the booking form on /book/ was never posted.
    expect(new Set(seen.map((s) => s.method))).toEqual(new Set(['HEAD', 'GET']));
    expect(seen.some((s) => s.url === '/submit' || s.body > 0)).toBe(false);
  });
});

describe('pageSpeedMobile', () => {
  it('reads the score and timings from a recorded response through the Google API client', async () => {
    const asked: string[] = [];
    const fetchImplementation = (async (input: string | URL | Request) => {
      asked.push(String(input instanceof Request ? input.url : input));
      return new Response(JSON.stringify(psi), { status: 200, headers: { 'content-type': 'application/json' } });
    }) as typeof fetch;
    expect(await pageSpeedMobile(HOME, { key: 'stub', fetchImplementation })).toEqual({ url: HOME, score: 42, lcpMs: 5123.4, tbtMs: 812.2, cls: 0.087 });
    expect(asked[0]).toContain('strategy=MOBILE');
    expect(asked[0]).toContain('category=PERFORMANCE');
  });

  it('makes no call without a key, since Google gives keyless calls no quota', async () => {
    let called = false;
    const fetchImplementation = (async () => ((called = true), new Response('{}'))) as typeof fetch;
    expect(await pageSpeedMobile(HOME, { key: '', fetchImplementation })).toBeNull();
    expect(called).toBe(false);
  });
});
