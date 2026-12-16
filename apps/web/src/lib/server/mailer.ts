import { appendFile } from "node:fs/promises";
import { FluentCrm } from "@prepwon/crm";
import { isLoopback } from "./config";

/**
 * Sends sign-in codes. In production they go out through the FluentCRM hub's
 * "send email to contact" (FLUENTCRM_AUTH is a WordPress application password,
 * `user:password`). Without it, development logs the code and production
 * refuses to start sign-in.
 *
 * PREPWON_TEST_MAILBOX=<file> appends each code to that file, for end-to-end
 * tests. It is honoured only outside production, or on a server whose public
 * URL is this machine (the e2e suite runs a production build on 127.0.0.1).
 */
export type SendCode = (email: string, code: string) => Promise<void>;

export const DEFAULT_FLUENTCRM_URL = "https://hub.otakusolutions.io";

export function codeEmail(code: string): { subject: string; html: string } {
  return {
    subject: `${code} is your Prepwon sign-in code`,
    html:
      `<p>Your Prepwon sign-in code is:</p>` +
      `<p style="font-size:28px;font-weight:700;letter-spacing:4px">${code}</p>` +
      `<p>It works once and expires in 10 minutes. If you didn't try to sign in, ignore this email.</p>`,
  };
}

export function fluentCrmMailer(crm: Pick<FluentCrm, "ensureContact" | "sendEmail">): SendCode {
  return async (email, code) => {
    const id = await crm.ensureContact(email);
    const { subject, html } = codeEmail(code);
    await crm.sendEmail(id, subject, html);
  };
}

export function fileMailer(path: string): SendCode {
  return async (email, code) => {
    await appendFile(path, `${JSON.stringify({ email, code, at: new Date().toISOString() })}\n`);
  };
}

type Env = Record<string, string | undefined>;

export interface MailerDeps {
  fetch?: typeof fetch;
  log?: (line: string) => void;
}

/** Picks how codes are sent. Throws when production has no way to send them. */
export function mailerFromEnv(env: Env, baseURL: string, deps: MailerDeps = {}): SendCode {
  const production = env.NODE_ENV === "production";
  const log = deps.log ?? ((line) => console.log(line));
  if (env.FLUENTCRM_AUTH) {
    const crm = new FluentCrm({ url: env.FLUENTCRM_URL || DEFAULT_FLUENTCRM_URL, auth: env.FLUENTCRM_AUTH, fetch: deps.fetch });
    return fluentCrmMailer(crm);
  }
  if (env.PREPWON_TEST_MAILBOX && (!production || isLoopback(baseURL))) {
    log(`[sign-in] codes go to the test mailbox file, not email`);
    return fileMailer(env.PREPWON_TEST_MAILBOX);
  }
  if (production) {
    throw new Error("Sign-in email is not set up: set FLUENTCRM_AUTH (a WordPress application password) on the server.");
  }
  return async (email, code) => log(`[sign-in] code for ${email}: ${code}`);
}
