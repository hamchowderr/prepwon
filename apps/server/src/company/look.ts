import type { LookupAddress } from 'node:dns';
import { lookup } from 'node:dns';
import { get, type RequestOptions } from 'node:https';
import { BlockList, isIP } from 'node:net';

import type { Client } from '@libsql/client';
import { type PageLook, toHex } from '@prepwon/domain';
import { firecrawlClient, withFirecrawlRetry } from '@prepwon/research';
import { z } from 'zod';

/** The browser draws a logo down to a small picture before it is saved; this is the most one may weigh, as text. */
export const MAX_LOGO_CHARS = 300_000;
const MAX_LOGO_BYTES = 1_000_000;

const color = z.string().regex(/^#[0-9a-f]{6}$/i, 'Pick a color like #0b5563').toLowerCase();

export const lookInput = z.strictObject({
  logo: z
    .strictObject({
      src: z.string().max(MAX_LOGO_CHARS, 'This logo is too large').regex(/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/, 'The logo must be a picture'),
      onDark: z.boolean(),
      wide: z.boolean(),
    })
    .nullable(),
  brand: color,
  hot: color,
  contactName: z.string().trim().min(1).max(80).nullable(),
  contactEmail: z.email().max(200).nullable(),
});

/** How the org's prospect pages look, in its own database. One row per org. */
export function lookStore(db: Client, now: () => Date = () => new Date()) {
  return {
    async get(): Promise<PageLook | null> {
      const r = (await db.execute('SELECT look FROM page_look WHERE id = 1')).rows[0];
      return r ? (JSON.parse(String(r.look)) as PageLook) : null;
    },
    async save(look: PageLook): Promise<PageLook> {
      await db.execute({
        sql: 'INSERT INTO page_look (id, look, updated_at) VALUES (1, ?, ?) ON CONFLICT (id) DO UPDATE SET look = excluded.look, updated_at = excluded.updated_at',
        args: [JSON.stringify(look), now().toISOString()],
      });
      return look;
    },
  };
}

/** What a website shows of the company's look. Each part is null when the site does not say. */
export interface SiteLook {
  /** A data: address, any picture type; the browser redraws it before it is saved. */
  logo: string | null;
  brand: string | null;
  hot: string | null;
}

/** The parts of Firecrawl's branding answer this uses. */
export interface SiteBranding {
  logo?: string | null;
  colors?: Record<string, string | undefined>;
}

export interface BrandReader {
  branding(url: string): Promise<SiteBranding | null>;
  /** The picture at an address, as a data: address; null when there is none worth using. */
  picture(url: string): Promise<string | null>;
}

/** The logo and two colours of a website. A second colour the same as the first is no second colour. */
export async function readSiteLook(reader: BrandReader, website: string): Promise<SiteLook> {
  const found = await reader.branding(website);
  if (!found) throw new Error('The website showed no branding');
  const { primary, accent, secondary } = found.colors ?? {};
  const brand = toHex(primary);
  const hot = [accent, secondary].map(toHex).find((c) => c && c !== brand) ?? null;
  const logo = found.logo ?? null;
  return { logo: logo && (await pictureFrom(reader, logo, website)), brand, hot };
}

async function pictureFrom(reader: BrandReader, logo: string, website: string): Promise<string | null> {
  if (/^data:image\/[a-z+.-]+[;,]/i.test(logo)) return logo.length <= MAX_LOGO_BYTES ? logo : null;
  if (!URL.canParse(logo, website)) return null;
  // A logo that cannot be fetched is left out; the colours are still worth offering.
  return reader.picture(new URL(logo, website).href).catch(() => null);
}

export function firecrawlBrandReader(): BrandReader {
  const client = firecrawlClient();
  return {
    async branding(url) {
      const doc = await withFirecrawlRetry(() => client.scrape(url, { formats: ['branding'] }), { label: `branding ${url}` });
      if ((doc.metadata?.statusCode ?? 200) >= 400) return null;
      return (doc.branding as SiteBranding | undefined) ?? null;
    },
    picture: fetchPicture,
  };
}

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
const publicLookup: NonNullable<RequestOptions['lookup']> = (hostname, options, done) => {
  lookup(hostname, { ...options, all: true }, (error, found: LookupAddress[]) => {
    const first = found?.[0];
    if (error || !first) return done(error ?? new Error(`No address for ${hostname}`), '', 0);
    if (!found.every((a) => isPublicAddress(a.address))) return done(new Error(`${hostname} is not a public address`), '', 0);
    if (options.all) return done(null, found);
    done(null, first.address, first.family);
  });
};

/** Downloads one picture over https, up to 1 MB, following at most two redirects. */
export function fetchPicture(address: string, hops = 2): Promise<string | null> {
  const url = new URL(address);
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (url.protocol !== 'https:' || (isIP(host) && !isPublicAddress(host))) return Promise.resolve(null);
  return new Promise((resolve, reject) => {
    const req = get(url, { lookup: publicLookup, signal: AbortSignal.timeout(10_000), headers: { accept: 'image/*' } }, (res) => {
      const status = res.statusCode ?? 0;
      if (status >= 300 && status < 400 && res.headers.location && hops > 0 && URL.canParse(res.headers.location, url)) {
        res.destroy();
        return resolve(fetchPicture(new URL(res.headers.location, url).href, hops - 1));
      }
      const type = res.headers['content-type']?.split(';')[0]?.trim() ?? '';
      if (status !== 200 || !/^image\/(png|jpeg|webp|svg\+xml|gif|avif)$/.test(type)) {
        res.destroy();
        return resolve(null);
      }
      const parts: Buffer[] = [];
      let size = 0;
      res.on('data', (part: Buffer) => {
        size += part.length;
        parts.push(part);
        if (size > MAX_LOGO_BYTES) {
          res.destroy();
          resolve(null);
        }
      });
      res.on('end', () => resolve(`data:${type};base64,${Buffer.concat(parts).toString('base64')}`));
      res.on('error', reject);
    });
    req.on('error', reject);
  });
}
