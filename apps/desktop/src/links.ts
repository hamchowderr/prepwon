/** Where a page in the window may go. */
export type Going =
  /** Another page of the web app: open it in the window. */
  | { to: 'window' }
  /** Another site or an email: open it in the browser or mail app. */
  | { to: 'browser'; url: string }
  /** Another service's sign-in: start it again from the same page in the browser. */
  | { to: 'connect'; url: string }
  | { to: 'nowhere' };

/** Only these leave the app. Anything else, such as file: or another program's link, does nothing. */
const OUTSIDE = new Set(['https:', 'http:', 'mailto:', 'tel:']);

/** Pages that send the rep to Google, HubSpot and others to connect an account. */
const CONNECTS = /^\/app\/(connections|calendar|setup\/calendar)(\/|$)/;

function parse(url: string): URL | null {
  try {
    return new URL(url);
  } catch {
    return null;
  }
}

export const isAppPage = (url: string, app: string): boolean => parse(url)?.origin === new URL(app).origin;

/** A link that opens a new window. */
export function newWindow(url: string, app: string): Going {
  if (isAppPage(url, app)) return { to: 'window' };
  const u = parse(url);
  return u && OUTSIDE.has(u.protocol) ? { to: 'browser', url: u.href } : { to: 'nowhere' };
}

/**
 * The window itself leaving `from`. Google refuses to sign people in inside another app's
 * window, and a sign-in has to end in the browser it began in. So connecting an
 * account opens the page it started on in the browser, where the rep presses Connect.
 */
export function leaving(url: string, from: string, app: string): Going {
  const going = newWindow(url, app);
  if (going.to !== 'browser' || !/^https?:/.test(going.url)) return going;
  const page = isAppPage(from, app) ? new URL(from) : null;
  return page && CONNECTS.test(page.pathname) ? { to: 'connect', url: page.origin + page.pathname } : going;
}
