/**
 * The server's settings, read from the environment once. Values, not secrets,
 * are checked here; nothing is printed.
 */
export interface ServerConfig {
  /** Control database URL: `file:` locally, `libsql://` on Turso. */
  controlDbUrl: string;
  controlDbToken?: string;
  /** Folder for organisation databases when they are local files. */
  dataDir: string;
  /** Better Auth secret, at least 32 characters. */
  authSecret: string;
  /** The public URL people open, e.g. https://app.prepwon.com. */
  baseURL: string;
  production: boolean;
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
    dataDir: env.PREPWON_DATA_DIR || "./data/orgs",
    authSecret,
    baseURL,
    production,
  };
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
