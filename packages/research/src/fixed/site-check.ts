/**
 * The site check: whether the buttons and links that lead to booking or
 * contact still work, and how fast the home page loads on a phone. Plain code,
 * no model. Links are only opened (HEAD, then GET when a site refuses HEAD);
 * forms are never sent, because that would contact the business.
 */
import type { Doc } from './gather.ts';
import type { LinkResult, Page, PhoneSpeed, Sources } from './sources.ts';

/** A fact measured in code, with the line it rests on and where that line came from. */
export interface Measured {
  field: string;
  value: string | string[];
  url: string;
  quote: string;
}

export interface ActionLink {
  /** The link's words, such as "Book Now". */
  text: string;
  url: string;
  /** The page the link was found on. */
  page: string;
}

/** Most links one report opens. */
export const MAX_LINKS = 15;

/** Words on a link, or in its path, that lead to booking, buying or getting in touch. */
const ACTION_WORDS = /\b(book|booking|schedul\w*|appointments?|reserv\w*|contact|quote|estimate|consult\w*|call|get started|request|enquir\w*|inquir\w*|order|buy|checkout)\b/i;

/** Booking and scheduling tools a button often hands the visitor to. */
const SCHEDULERS = [
  'calendly.com',
  'acuityscheduling.com',
  'as.me',
  'squareup.com',
  'square.site',
  'vagaro.com',
  'mindbodyonline.com',
  'zocdoc.com',
  'housecallpro.com',
  'getjobber.com',
  'servicetitan.com',
  'setmore.com',
  'booksy.com',
  'schedulicity.com',
  'opentable.com',
  'resy.com',
  'exploretock.com',
  'fresha.com',
  'gettimely.com',
  'janeapp.com',
  'nexhealth.com',
  'localmed.com',
  'simplybook.me',
  'youcanbook.me',
  'tidycal.com',
  'cal.com',
  'meetings.hubspot.com',
  'zohobookings.com',
  'bookings.zoho.com',
  'clover.com',
  'toasttab.com',
];

/** Markdown links `[words](url)`, image links included; the url may carry a "title". */
const MD_LINK = /\[([^\]]*)\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/g;

const hostOf = (url: string) => new URL(url).hostname.replace(/^www\./, '').toLowerCase();

const isScheduler = (url: string) => {
  try {
    const host = hostOf(url);
    return SCHEDULERS.some((s) => host === s || host.endsWith(`.${s}`));
  } catch {
    return false;
  }
};

const cleanText = (t: string) =>
  t
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/[*_`#\\]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

/**
 * The links on the pages read that lead to booking or contact: phone and email
 * links, links to a scheduling tool, and links whose words or path name a next
 * step. Each url once, in reading order, at most {@link MAX_LINKS}.
 */
export function pickActionLinks(pages: Page[], max = MAX_LINKS): ActionLink[] {
  const seen = new Set<string>();
  const out: ActionLink[] = [];
  for (const page of pages) {
    for (const m of page.markdown.matchAll(MD_LINK)) {
      if (out.length >= max) return out;
      const text = cleanText(m[1] ?? '');
      let url: string;
      try {
        url = new URL(m[2]!, page.url).href;
      } catch {
        continue;
      }
      const scheme = url.split(':')[0]!.toLowerCase();
      if (!['http', 'https', 'tel', 'mailto'].includes(scheme)) continue;
      const path = scheme.startsWith('http') ? new URL(url).pathname.replace(/[-_/]+/g, ' ') : '';
      const wanted = scheme === 'tel' || scheme === 'mailto' || isScheduler(url) || ACTION_WORDS.test(text) || ACTION_WORDS.test(path);
      if (!wanted) continue;
      const key = url.replace(/#.*$/, '');
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ text: text || url, url: key, page: page.url });
    }
  }
  return out;
}

export type LinkState = 'works' | 'dead' | 'blocked' | 'no answer' | 'not opened';

/** What a link's answer means for a visitor. A site that refuses automated checks is not called dead. */
export function linkState(r: LinkResult): LinkState {
  if (r.status == null) return r.error === 'timeout' ? 'no answer' : 'dead';
  if (r.status < 400) return 'works';
  if ([401, 403, 405, 429].includes(r.status)) return 'blocked';
  return 'dead';
}

const linkLine = (l: ActionLink, r: LinkResult | null): { line: string; state: LinkState } => {
  if (!r) {
    const kind = l.url.startsWith('tel:') ? 'a phone link' : 'an email link';
    return { line: `"${l.text}" is ${kind} (${decodeURIComponent(l.url.replace(/^(tel|mailto):/i, ''))}), not opened`, state: 'not opened' };
  }
  const state = linkState(r);
  const why =
    r.status != null ? `answered ${r.status}` : r.error === 'timeout' ? 'gave no answer within 10 seconds' : r.error === 'dns' ? 'has no such address' : 'could not be reached';
  const said: Record<LinkState, string> = {
    works: 'works',
    dead: 'is dead',
    blocked: 'refused the automated check, open it by hand',
    'no answer': 'gave no answer',
    'not opened': 'not opened',
  };
  return { line: `"${l.text}" goes to ${l.url} and ${said[state]} (${why})`, state };
};

const seconds = (ms: number | null) => (ms == null ? null : `${(ms / 1000).toFixed(1)} s`);

/** PageSpeed's mobile lab test as one line. */
export function speedLine(s: PhoneSpeed): string {
  const parts = [
    s.score != null && `performance score ${s.score} of 100`,
    s.lcpMs != null && `main content shows at ${seconds(s.lcpMs)}`,
    s.tbtMs != null && `the page is blocked for ${Math.round(s.tbtMs)} ms while loading`,
    s.cls != null && `layout shift ${s.cls}`,
  ].filter(Boolean);
  return `Google PageSpeed Insights, mobile test of ${s.url}: ${parts.join('; ')}`;
}

interface CruxMetric {
  id?: string;
  unit?: string;
  p75?: number;
  rating?: string;
}

interface Crux {
  attribution?: { notice?: string; source_url?: string };
  collection_period?: { first_date?: string; last_date?: string };
  core_web_vitals?: { passes?: boolean | null };
  metrics?: CruxMetric[];
}

const CRUX_NAMES: Record<string, string> = { lcp: 'main content shows at', inp: 'response to taps', cls: 'layout shift' };

/** Chrome UX field data as one line, ending with Google's attribution. */
export function cruxLine(c: Crux): string | null {
  const metrics = (c.metrics ?? []).filter((m) => m.id && CRUX_NAMES[m.id] && m.p75 != null);
  if (metrics.length === 0) return null;
  const rating = (r?: string) => (r ? ` (${r.replace(/_/g, ' ')})` : '');
  const parts = metrics.map((m) => `${CRUX_NAMES[m.id!]} ${m.unit === 'ms' ? (m.id === 'lcp' ? seconds(m.p75!) : `${m.p75} ms`) : m.p75}${rating(m.rating)}`);
  const period = c.collection_period?.first_date ? `, ${c.collection_period.first_date} to ${c.collection_period.last_date}` : '';
  const pass = c.core_web_vitals?.passes == null ? '' : c.core_web_vitals.passes ? '; passes Core Web Vitals' : '; does not pass Core Web Vitals';
  const notice = c.attribution?.notice ?? 'Chrome UX Report data by Google, licensed under CC BY 4.0.';
  return `Real Chrome users on phones${period}: ${parts.join('; ')}${pass}. ${notice}`;
}

export const CRUX_URL = 'https://developer.chrome.com/docs/crux';

export const pageSpeedUrl = (url: string) => `https://pagespeed.web.dev/analysis?url=${encodeURIComponent(url)}&form_factor=mobile`;

export interface SiteCheck {
  docs: Doc[];
  measured: Measured[];
  checked: string[];
}

/**
 * Opens each booking and contact link on the pages read, and measures the home
 * page's speed on a phone. Each result is a `site` doc with its url; the two
 * findings are measured facts (`site_links`, `site_speed`). Never throws.
 */
export async function checkSite(website: string, pages: Page[], sources: Sources): Promise<SiteCheck> {
  const docs: Doc[] = [];
  const measured: Measured[] = [];
  const checked: string[] = [];

  const links = pickActionLinks(pages);
  const speedWork = (async () => {
    const [psi, crux] = await Promise.all([
      sources.phoneSpeed ? sources.phoneSpeed(website).catch(() => null) : Promise.resolve(null),
      sources.run('crux', 'vitals/current', { origin: new URL(website).origin, formFactor: 'PHONE' }).catch(() => null),
    ]);
    return { psi, crux: crux as Crux | null };
  })();

  if (links.length && sources.probe) {
    const results = await Promise.all(links.map((l) => (/^(tel|mailto):/i.test(l.url) ? Promise.resolve(null) : sources.probe!(l.url).catch((): LinkResult => ({ status: null, error: 'failed' })))));
    const lines = links.map((l, i) => ({ link: l, ...linkLine(l, results[i] ?? null) }));
    for (const { link, line } of lines) {
      docs.push({ kind: 'site', url: /^(tel|mailto):/i.test(link.url) ? link.page : link.url, title: `Link check: ${link.text}`, text: `On ${link.page}, ${line}.` });
    }
    const dead = lines.find((l) => l.state === 'dead');
    const lead = dead ?? lines[0]!;
    const counts = (['works', 'dead', 'blocked', 'no answer', 'not opened'] as LinkState[])
      .map((s) => [s, lines.filter((l) => l.state === s).length] as const)
      .filter(([, n]) => n > 0)
      .map(([s, n]) => `${n} ${s === 'works' ? 'working' : s}`);
    const summary = `Checked ${lines.length} booking and contact links: ${counts.join(', ')}`;
    measured.push({
      field: 'site_links',
      value: [summary, ...lines.map((l) => l.line)],
      url: docs[lines.indexOf(lead)]!.url,
      quote: `On ${lead.link.page}, ${lead.line}.`,
    });
  } else if (!links.length) checked.push('Booking and contact links: none found on the pages read');

  const { psi, crux } = await speedWork;
  const speed: string[] = [];
  let source: { url: string; quote: string } | null = null;
  if (psi) {
    const line = speedLine(psi);
    docs.push({ kind: 'site', url: pageSpeedUrl(website), title: 'Mobile speed test', text: line });
    speed.push(line);
    source = { url: pageSpeedUrl(website), quote: line };
  }
  const cl = crux ? cruxLine(crux) : null;
  if (cl) {
    const url = crux?.attribution?.source_url ?? CRUX_URL;
    docs.push({ kind: 'site', url, title: 'Chrome UX Report', text: cl });
    speed.push(cl);
    source ??= { url, quote: cl };
  }
  if (source) measured.push({ field: 'site_speed', value: speed, ...source });
  else checked.push('Mobile speed: could not be measured this time');

  return { docs, measured, checked };
}
