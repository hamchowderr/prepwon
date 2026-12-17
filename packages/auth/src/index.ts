/**
 * Sign-in for Prepwon: emailed 6-digit codes on Better Auth, no passwords.
 * Anyone can sign up with an email code; there is no card and no allow-list.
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
import { getMigrations } from 'better-auth/db/migration';
import { emailOTP } from 'better-auth/plugins';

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
}

export const CODE_LENGTH = 6;
export const CODE_TTL_SECONDS = 10 * 60;
export const CODE_ATTEMPTS = 5;
export const SESSION_TTL_SECONDS = 30 * 24 * 60 * 60;

function authConfig(options: AuthOptions) {
  if (options.secret.length < 32) throw new Error('The auth secret must be at least 32 characters.');
  const onSendError =
    options.onSendError ?? ((error, email) => console.error(`[AUTH] Sign-in code to ${email} was not sent`, error));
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

export {
  codeEmail,
  inviteEmail,
  mailerFromEnv,
  mailSenderFromEnv,
  parseSender,
  toSendMail,
  toSendMailer,
  type MailEnvOptions,
  type MailMessage,
  type SendMail,
  type Sender,
  type ToSendClient,
} from './mail.ts';
