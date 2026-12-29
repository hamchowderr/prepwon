/**
 * Sign-in for Prepwon: emailed 6-digit codes on Better Auth, no passwords.
 * Existing accounts always sign in. A new email makes an account only when
 * `canSignIn` lets it (Prepwon is a closed beta); otherwise the code request
 * is refused with `BETA_WAITLIST` and no code is sent.
 *
 * The caller supplies the database (a Better Auth `database` option: a Kysely
 * dialect for Turso, or `node:sqlite` in tests) and the function that sends a
 * code, so this package picks no mail provider and no database driver.
 *
 * Better Auth's email OTP docs: "don't await the email sending to prevent
 * timing attacks". `sendVerificationOTP` starts the send and returns at once,
 * so the answer takes the same time whether or not the address has an account.
 */
import { betterAuth, type BetterAuthOptions } from 'better-auth';
import { APIError, createAuthMiddleware } from 'better-auth/api';
import { getMigrations } from 'better-auth/db/migration';
import { emailOTP } from 'better-auth/plugins';
import { RateLimiterMemory } from 'rate-limiter-flexible';

export type SendCode = (email: string, code: string) => Promise<void>;

export interface AuthOptions {
  /** Better Auth's `database` option. */
  database: BetterAuthOptions['database'];
  /** At least 32 characters. */
  secret: string;
  /** The server's public URL, e.g. https://app.prepwon.com. */
  baseURL: string;
  sendCode: SendCode;
  /** Called when a code could not be sent; the request has already answered. */
  onSendError?: (error: unknown, email: string) => void;
  /**
   * Whether an email with no account yet may make one. Left out, anyone may.
   * Emails reach it trimmed and lower-cased.
   */
  canSignIn?: (email: string) => Promise<boolean>;
  /** How many sign-in codes one email address may be sent in an hour. Default `CODES_PER_HOUR`. */
  codesPerHour?: number;
}

/** The error code a refused new email gets, so the sign-in page can offer the waitlist. */
export const BETA_WAITLIST = 'BETA_WAITLIST';
const REFUSED_MESSAGE = 'prepwon is in a closed beta. Join the waitlist and we will email you when your spot opens.';

const refused = () => APIError.from('FORBIDDEN', { code: BETA_WAITLIST, message: REFUSED_MESSAGE });

/** The error code when an email has had its codes for the hour. */
export const TOO_MANY_CODES = 'TOO_MANY_CODES';
/** How many sign-in codes one email address may be sent in an hour. */
export const CODES_PER_HOUR = 5;

const tooManyCodes = () =>
  APIError.from('TOO_MANY_REQUESTS', {
    code: TOO_MANY_CODES,
    message: 'We already sent several codes to this email. Use the newest one, or try again in an hour.',
  });

export const CODE_LENGTH = 6;
export const CODE_TTL_SECONDS = 10 * 60;
export const CODE_ATTEMPTS = 5;
export const SESSION_TTL_SECONDS = 30 * 24 * 60 * 60;

function authConfig(options: AuthOptions) {
  if (options.secret.length < 32) throw new Error('The auth secret must be at least 32 characters.');
  const onSendError =
    options.onSendError ?? ((error, email) => console.error(`[AUTH] Sign-in code to ${email} was not sent`, error));
  const { canSignIn } = options;
  // Counted in this server's memory: a restart starting the counts again is harmless.
  const codes = new RateLimiterMemory({ points: options.codesPerHour ?? CODES_PER_HOUR, duration: 3600 });
  return {
    appName: 'Prepwon',
    baseURL: options.baseURL,
    secret: options.secret,
    database: options.database,
    user: { modelName: 'auth_user' },
    session: { modelName: 'auth_session', expiresIn: SESSION_TTL_SECONDS, updateAge: 24 * 60 * 60 },
    account: { modelName: 'auth_account' },
    verification: { modelName: 'auth_verification' },
    emailAndPassword: { enabled: false },
    telemetry: { enabled: false },
    hooks: {
      // Runs before a code is made, so a refused email is never sent one.
      before: createAuthMiddleware(async (ctx) => {
        if (ctx.path !== '/email-otp/send-verification-otp') return;
        const body = ctx.body as { email?: unknown; type?: unknown } | undefined;
        if (body?.type !== 'sign-in' || typeof body.email !== 'string') return;
        const email = body.email.trim().toLowerCase();
        if (canSignIn && !(await ctx.context.internalAdapter.findUserByEmail(email)) && !(await canSignIn(email))) {
          throw refused();
        }
        // The same answer whether or not the address has an account.
        await codes.consume(email).catch(() => {
          throw tooManyCodes();
        });
      }),
    },
    databaseHooks: {
      user: {
        create: {
          // A second lock: no account is made for a refused email, whatever the route.
          async before(user) {
            if (canSignIn && !(await canSignIn(user.email.trim().toLowerCase()))) throw refused();
          },
        },
      },
    },
    plugins: [
      emailOTP({
        otpLength: CODE_LENGTH,
        expiresIn: CODE_TTL_SECONDS,
        allowedAttempts: CODE_ATTEMPTS,
        storeOTP: 'hashed',
        async sendVerificationOTP({ email, otp, type }) {
          if (type !== 'sign-in') return;
          void options.sendCode(email, otp).catch((error: unknown) => onSendError(error, email));
        },
      }),
    ],
  } satisfies BetterAuthOptions;
}

export function createAuth(options: AuthOptions) {
  return betterAuth(authConfig(options));
}

export type Auth = ReturnType<typeof createAuth>;

/** Creates or updates Better Auth's tables. Safe to run again. */
export async function migrateAuth(options: AuthOptions): Promise<void> {
  const { runMigrations } = await getMigrations(authConfig(options));
  await runMigrations();
}

export interface SignedInUser {
  id: string;
  email: string;
  name: string;
}

/** The signed-in user for a request's headers, or null. */
export async function signedInUser(auth: Auth, headers: Headers): Promise<SignedInUser | null> {
  const session = await auth.api.getSession({ headers });
  if (!session) return null;
  const { id, email, name } = session.user;
  return { id, email, name };
}

/**
 * Whether the user is signed in to the desktop app on any computer. The app's window
 * is Electron, which says so in the browser name Better Auth keeps with each session.
 * Its own listSessions answers only in the first day after a sign-in.
 */
export async function hasDesktopApp(auth: Auth, userId: string): Promise<boolean> {
  const { internalAdapter } = await auth.$context;
  const sessions = await internalAdapter.listSessions(userId, { onlyActiveSessions: true });
  return sessions.some((s) => /\bElectron\//.test(s.userAgent ?? ''));
}

export {
  betaApprovedEmail,
  codeEmail,
  inviteEmail,
  mailerFromEnv,
  mailSenderFromEnv,
  parseSender,
  toSendMailer,
  type MailEnvOptions,
  type MailMessage,
  type SendMail,
  type ToSendClient,
} from './mail.ts';
