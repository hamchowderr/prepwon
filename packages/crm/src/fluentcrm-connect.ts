import { FluentCrm } from './fluentcrm.ts';

/**
 * Connecting a company's own FluentCRM: WordPress's approval page
 * (`authorize-application.php`) hands Prepwon an application password in the
 * return address. That one is used once, to make a second password nobody has
 * seen, and is deleted.
 */
export type FluentCrmProblem =
  /** Not a public https address, or nothing there that answers as WordPress. */
  | 'address'
  /** WordPress without FluentCRM. */
  | 'no-fluentcrm'
  /** Application passwords are off, so there is no approval page. */
  | 'passwords-off'
  /** The site did not accept the approval it just gave. */
  | 'rejected'
  /** The person who approved may not manage FluentCRM. */
  | 'permission'
  | 'failed';

export class FluentCrmError extends Error {
  constructor(readonly problem: FluentCrmProblem) {
    super(`FluentCRM could not be connected (${problem})`);
  }
}

export interface FluentCrmSite {
  /** Where its REST API is, e.g. https://crm.example.com. */
  home: string;
  /** WordPress's own approval page. */
  approve: string;
}

/** Tells Prepwon's application passwords apart from others on the site. */
const APP_ID = '0b7c9a52-6d0f-4a57-9a43-2f4d0c1e8b36';
const APP_NAME = 'Prepwon';

/** The site's address from what someone typed or pasted, or null. */
export function siteAddress(typed: string): string | null {
  const text = typed.trim().replace(/^http:\/\//i, 'https://');
  const full = /^[a-z][a-z0-9+.-]*:/i.test(text) && !/^[^/:]+:\d/.test(text) ? text : `https://${text}`;
  if (!URL.canParse(full)) return null;
  const url = new URL(full);
  if (url.protocol !== 'https:' || url.username || url.password || !url.hostname.includes('.')) return null;
  return url.origin + url.pathname.replace(/\/(wp-admin|wp-login\.php|wp-json)(\/.*)?$/, '').replace(/\/+$/, '');
}

const https = (address: unknown): URL | null => {
  if (typeof address !== 'string' || !URL.canParse(address)) return null;
  const url = new URL(address);
  // Behind a proxy WordPress can name itself with http; Prepwon only ever uses https.
  if (url.protocol === 'http:') url.protocol = 'https:';
  return url.protocol === 'https:' ? url : null;
};

interface SiteIndex {
  home?: string;
  url?: string;
  namespaces?: string[];
  authentication?: { 'application-passwords'?: { endpoints?: { authorization?: string } } } | unknown[];
}

/** Asks a site what it is. Throws a FluentCrmError unless it runs FluentCRM and can approve an app. */
export async function readFluentCrmSite(typed: string, fetchImpl: typeof fetch): Promise<FluentCrmSite> {
  const address = siteAddress(typed);
  if (!address) throw new FluentCrmError('address');
  let index: SiteIndex | null;
  try {
    const res = await fetchImpl(`${address}/wp-json/`);
    index = res.ok ? ((await res.json()) as SiteIndex | null) : null;
  } catch {
    index = null;
  }
  const home = https(index?.home);
  if (!index || !home || !Array.isArray(index.namespaces)) throw new FluentCrmError('address');
  if (!index.namespaces.includes('fluent-crm/v2')) throw new FluentCrmError('no-fluentcrm');
  const auth = index.authentication;
  const approve = https(auth && !Array.isArray(auth) ? auth['application-passwords']?.endpoints?.authorization : null);
  if (!approve) throw new FluentCrmError('passwords-off');
  // The person is sent there to sign in, so it must be the site's own page.
  if (![home.host, https(index.url)?.host].includes(approve.host)) throw new FluentCrmError('address');
  return { home: home.href.replace(/\/+$/, ''), approve: approve.href };
}

/** The approval page's address, with where to come back to. */
export function approvalLink(site: FluentCrmSite, back: string): string {
  const url = new URL(site.approve);
  url.searchParams.set('app_name', APP_NAME);
  url.searchParams.set('app_id', APP_ID);
  url.searchParams.set('success_url', back);
  return url.href;
}

function passwords(home: string, auth: string, fetchImpl: typeof fetch) {
  return async (method: string, path: string, body?: unknown): Promise<Response> =>
    fetchImpl(`${home}/wp-json/wp/v2/users/me/application-passwords${path}`, {
      method,
      headers: { authorization: `Basic ${Buffer.from(auth).toString('base64')}`, ...(body ? { 'content-type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
}

/** Deletes the application password it signs in with. Best effort: a site that is gone has nothing left to protect. */
export async function revokeFluentCrm(home: string, auth: string, fetchImpl: typeof fetch): Promise<boolean> {
  const call = passwords(home, auth, fetchImpl);
  try {
    const own = await call('GET', '/introspect');
    if (!own.ok) return false;
    const { uuid } = (await own.json()) as { uuid: string };
    return (await call('DELETE', `/${encodeURIComponent(uuid)}`)).ok;
  } catch {
    return false;
  }
}

/**
 * Swaps the password from the return address for one only this server has
 * seen, after a real read of contacts and fields. Returns `user:password`.
 * Whatever happens, the first password is deleted.
 */
export async function acceptFluentCrm(home: string, given: { user: string; password: string }, fetchImpl: typeof fetch): Promise<string> {
  const first = `${given.user}:${given.password}`;
  let kept: string | null = null;
  try {
    const made = await passwords(home, first, fetchImpl)('POST', '', { name: APP_NAME, app_id: APP_ID });
    if (made.status === 401 || made.status === 403) throw new FluentCrmError('rejected');
    const password = made.ok ? ((await made.json()) as { password?: string }).password : null;
    if (!password) throw new FluentCrmError('failed');
    kept = `${given.user}:${password}`;
    const state = await new FluentCrm({ url: home, auth: kept, fetch: fetchImpl }).check(true);
    if (state !== 'ready') throw new FluentCrmError(state === 'refused' ? 'permission' : 'failed');
    return kept;
  } catch (error) {
    if (kept) await revokeFluentCrm(home, kept, fetchImpl);
    throw error instanceof FluentCrmError ? error : new FluentCrmError('failed');
  } finally {
    await revokeFluentCrm(home, first, fetchImpl);
  }
}
