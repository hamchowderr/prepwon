import { appendFile } from "node:fs/promises";
import {
  mailerFromEnv as authMailerFromEnv,
  mailSenderFromEnv as authMailSenderFromEnv,
  type MailEnvOptions,
  type SendCode,
  type SendMail,
} from "@prepwon/auth";
import { isLoopback } from "./config";

/**
 * Sends sign-in codes. With TOSEND_API_KEY and MAIL_FROM set they go out
 * through toSend (the mailer in @prepwon/auth). Without them, development logs
 * the code and production refuses to start sign-in.
 *
 * PREPWON_TEST_MAILBOX=<file> appends each code to that file, for end-to-end
 * tests. It is honoured only outside production, or on a server whose public
 * URL is this machine (the e2e suite runs a production build on 127.0.0.1).
 */
export type { SendCode, SendMail };

export function fileMailer(path: string): SendCode {
  return async (email, code) => {
    await appendFile(path, `${JSON.stringify({ email, code, at: new Date().toISOString() })}\n`);
  };
}

type Env = Record<string, string | undefined>;

/** Picks how codes are sent. Throws when production has no way to send them. */
export function mailerFromEnv(env: Env, baseURL: string, deps: MailEnvOptions = {}): SendCode {
  const production = env.NODE_ENV === "production";
  const log = deps.log ?? ((line) => console.log(line));
  if (!env.TOSEND_API_KEY && env.PREPWON_TEST_MAILBOX && (!production || isLoopback(baseURL))) {
    log(`[sign-in] codes go to the test mailbox file, not email`);
    return fileMailer(env.PREPWON_TEST_MAILBOX);
  }
  return authMailerFromEnv(env, { ...deps, log });
}

/** Other emails (team invites) go to the same test mailbox file, one JSON line each. */
export function fileMailSender(path: string): SendMail {
  return async (email, { subject, text }) => {
    await appendFile(path, `${JSON.stringify({ email, subject, text, at: new Date().toISOString() })}\n`);
  };
}

/** Picks how other emails are sent, by the same rules as sign-in codes. */
export function mailSenderFromEnv(env: Env, baseURL: string, deps: MailEnvOptions = {}): SendMail {
  const production = env.NODE_ENV === "production";
  if (!env.TOSEND_API_KEY && env.PREPWON_TEST_MAILBOX && (!production || isLoopback(baseURL))) return fileMailSender(env.PREPWON_TEST_MAILBOX);
  return authMailSenderFromEnv(env, deps);
}
