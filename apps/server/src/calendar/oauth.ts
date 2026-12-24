import type { CalendarPlatform } from '@prepwon/meetings';
import { Google, MicrosoftEntraId } from 'arctic';

/**
 * The calendar sign-in for reps: the OAuth 2.0 code flow with PKCE, through
 * Arctic, on the platform's own Google and Microsoft apps. The refresh token it
 * returns goes straight to Recall, which keeps it and refreshes access itself
 * (https://docs.recall.ai/docs/calendar-v2-integration-guide). Prepwon never
 * stores it.
 */
export interface CalendarAuth {
  platforms: CalendarPlatform[];
  authUrl(platform: CalendarPlatform, state: string, verifier: string): URL;
  refreshToken(platform: CalendarPlatform, code: string, verifier: string): Promise<string>;
  /** The OAuth client Recall refreshes the token with. */
  client(platform: CalendarPlatform): { id: string; secret: string };
}

export interface OAuthApp {
  id: string;
  secret: string;
}

/** Read-only access to events, plus the email that names the calendar. */
export const GOOGLE_SCOPES = ['https://www.googleapis.com/auth/calendar.events.readonly', 'https://www.googleapis.com/auth/userinfo.email'];
export const MICROSOFT_SCOPES = ['offline_access', 'openid', 'email', 'Calendars.Read'];

export const CALENDAR_CALLBACK_PATH = '/calendar/oauth/callback';
/** Where the web app hands the provider's answer back, with the signed-in person's session. */
export const CALENDAR_FINISH_PATH = '/calendar/oauth/finish';
/** The web app's page the callback goes on to. */
export const CALENDAR_FINISH_PAGE = '/app/calendar/finish';

export function calendarAuth(apps: { google?: OAuthApp; microsoft?: OAuthApp & { tenant?: string } }, publicUrl: string): CalendarAuth {
  const redirect = `${publicUrl}${CALENDAR_CALLBACK_PATH}`;
  const google = apps.google && new Google(apps.google.id, apps.google.secret, redirect);
  const microsoft = apps.microsoft && new MicrosoftEntraId(apps.microsoft.tenant ?? 'common', apps.microsoft.id, apps.microsoft.secret, redirect);
  const app = (platform: CalendarPlatform) => {
    const a = platform === 'google_calendar' ? apps.google : apps.microsoft;
    if (!a) throw new Error(`${platform} sign-in is not set up`);
    return a;
  };
  return {
    platforms: [...(google ? (['google_calendar'] as const) : []), ...(microsoft ? (['microsoft_outlook'] as const) : [])],
    authUrl(platform, state, verifier) {
      if (platform === 'google_calendar' && google) {
        const url = google.createAuthorizationURL(state, verifier, GOOGLE_SCOPES);
        // Google returns a refresh token only for offline access, and again only when asked to consent.
        url.searchParams.set('access_type', 'offline');
        url.searchParams.set('prompt', 'consent');
        return url;
      }
      if (platform === 'microsoft_outlook' && microsoft) return microsoft.createAuthorizationURL(state, verifier, MICROSOFT_SCOPES);
      throw new Error(`${platform} sign-in is not set up`);
    },
    async refreshToken(platform, code, verifier) {
      const provider = platform === 'google_calendar' ? google : microsoft;
      if (!provider) throw new Error(`${platform} sign-in is not set up`);
      const tokens = await provider.validateAuthorizationCode(code, verifier);
      if (!tokens.hasRefreshToken()) throw new Error('The sign-in returned no refresh token');
      return tokens.refreshToken();
    },
    client: (platform) => {
      const a = app(platform);
      return { id: a.id, secret: a.secret };
    },
  };
}

/** The apps set in the environment; a platform without both values is left out. */
export function calendarAppsFromEnv(env: NodeJS.ProcessEnv) {
  const pair = (id?: string, secret?: string) => (id && secret ? { id, secret } : undefined);
  const microsoft = pair(env.MICROSOFT_CALENDAR_CLIENT_ID, env.MICROSOFT_CALENDAR_CLIENT_SECRET);
  return {
    google: pair(env.GOOGLE_CALENDAR_CLIENT_ID, env.GOOGLE_CALENDAR_CLIENT_SECRET),
    microsoft: microsoft && { ...microsoft, tenant: env.MICROSOFT_CALENDAR_TENANT || 'common' },
  };
}
