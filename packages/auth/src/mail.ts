/**
 * Sign-in code email, sent through toSend (https://tosend.com) with its
 * official SDK. TOSEND_API_KEY is a sending key from the toSend dashboard;
 * MAIL_FROM is the sender, `Name <address>` or a bare address, on a domain
 * verified in that toSend workspace.
 */
import { ToSend, type SendEmailParams } from 'tosend';
import type { SendCode } from './index.ts';

export interface Sender {
  email: string;
  name?: string;
}

/** The part of the toSend client this module uses. */
export interface ToSendClient {
  send(params: SendEmailParams): Promise<{ message_id: string }>;
}

export function codeEmail(code: string): { subject: string; html: string; text: string } {
  return {
    subject: `${code} is your Prepwon sign-in code`,
    html:
      '<p>Your Prepwon sign-in code is:</p>' +
      `<p style="font-size:28px;font-weight:700;letter-spacing:4px">${code}</p>` +
      "<p>It works once and expires in 10 minutes. If you didn't try to sign in, ignore this email.</p>",
    text: `Your Prepwon sign-in code is ${code}. It works once and expires in 10 minutes. If you didn't try to sign in, ignore this email.`,
  };
}

/** Reads `Name <address>` or a bare address. */
export function parseSender(value: string): Sender {
  const match = /^\s*(.*?)\s*<\s*([^<>\s]+@[^<>\s]+)\s*>\s*$/.exec(value);
  if (match) {
    const [, name = '', email = ''] = match;
    return name ? { name: name.replace(/^"|"$/g, ''), email } : { email };
  }
  const email = value.trim();
  if (!/^[^\s@]+@[^\s@]+$/.test(email)) throw new Error(`MAIL_FROM is not an email address: ${value}`);
  return { email };
}

export function toSendMailer(client: ToSendClient, from: Sender): SendCode {
  return async (email, code) => {
    const { subject, html, text } = codeEmail(code);
    await client.send({ from, to: [{ email }], subject, html, text });
  };
}

export interface MailEnvOptions {
  /** Builds the toSend client; tests pass a fake. */
  client?: (apiKey: string) => ToSendClient;
  log?: (line: string) => void;
}

/**
 * The code mailer for this environment: toSend when TOSEND_API_KEY is set
 * (MAIL_FROM is then required). Without a key, codes are written to the log
 * outside production, and production refuses to start.
 */
export function mailerFromEnv(env: Record<string, string | undefined>, options: MailEnvOptions = {}): SendCode {
  const apiKey = env.TOSEND_API_KEY;
  if (apiKey) {
    if (!env.MAIL_FROM) throw new Error('TOSEND_API_KEY is set but MAIL_FROM is not.');
    const client = options.client ? options.client(apiKey) : new ToSend({ apiKey });
    return toSendMailer(client, parseSender(env.MAIL_FROM));
  }
  if (env.NODE_ENV === 'production') {
    throw new Error('Sign-in email is not set up: set TOSEND_API_KEY and MAIL_FROM on the server.');
  }
  const log = options.log ?? ((line: string) => console.log(line));
  return async (email, code) => log(`[sign-in] code for ${email}: ${code}`);
}
