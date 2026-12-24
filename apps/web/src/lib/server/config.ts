import { adminEmailsFromEnv } from "@prepwon/db";

/**
 * The server's settings, read from the environment once. Values, not secrets,
 * are checked here; nothing is printed.
 */
export interface ServerConfig {
  /** Control database URL: `file:` locally, `libsql://` on Turso. */
  controlDbUrl: string;
  controlDbToken?: string;
  /** Better Auth secret, at least 32 characters. */
  authSecret: string;
  /** The public URL people open, e.g. https://app.prepwon.com. */
  baseURL: string;
  production: boolean;
  /**
   * `waitlist` (the default): a new email makes an account only once an admin
   * approved it, a company invited it, or it is an admin's. `open`: anyone may.
   */
  signUps: "waitlist" | "open";
  /** Admin emails, lower-cased: they always sign in and run the beta waitlist. */
  adminEmails: Set<string>;
  /** The marketing site, e.g. https://prepwon.com: waitlist share links point at its /start page. */
  siteURL: string;
  /** Sign-in codes one email may be sent in an hour; unset, the auth package's own limit. */
  codesPerHour?: number;
}

/** A fixed secret for local development only; production refuses to start without its own. */
const DEV_SECRET = "prepwon-local-development-secret-not-for-production";

type Env = Record<string, string | undefined>;

export function readConfig(env: Env = process.env): ServerConfig {
  const production = env.NODE_ENV === "production";
  const authSecret = env.BETTER_AUTH_SECRET || (production ? "" : DEV_SECRET);
  if (!authSecret) {
    throw new Error("Sign-in is not set up: set BETTER_AUTH_SECRET (32 or more characters) on the server.");
  }
  const baseURL = (env.BETTER_AUTH_URL || env.PUBLIC_URL || (production ? "" : "http://localhost:3000")).replace(/\/+$/, "");
  if (!baseURL) {
    throw new Error("Sign-in is not set up: set BETTER_AUTH_URL or PUBLIC_URL to the address people open.");
  }
  return {
    controlDbUrl: env.PREPWON_CONTROL_DB_URL || "file:./data/control.db",
    controlDbToken: env.PREPWON_CONTROL_DB_TOKEN || undefined,
    authSecret,
    baseURL,
    production,
    signUps: env.PREPWON_SIGN_UPS === "open" ? "open" : "waitlist",
    adminEmails: adminEmailsFromEnv(env),
    siteURL: (env.PREPWON_SITE_URL || "https://prepwon.com").replace(/\/+$/, ""),
    codesPerHour: positiveInt(env.PREPWON_CODES_PER_HOUR),
  };
}

/** A whole number above zero, or undefined for anything else. */
function positiveInt(value: string | undefined): number | undefined {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : undefined;
}

/** True when the URL's host is this machine (localhost, 127.x, ::1). */
export function isLoopback(url: string): boolean {
  try {
    const host = new URL(url).hostname;
    return host === "localhost" || host === "[::1]" || host === "::1" || /^127\./.test(host);
  } catch {
    return false;
  }
}
