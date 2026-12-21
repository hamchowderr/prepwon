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

/** Any other email Prepwon sends, such as a team invite. */
export type MailMessage = { subject: string; html: string; text: string };
export type SendMail = (to: string, message: MailMessage) => Promise<void>;

const escapeHtml = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** The invite a teammate gets: who asked, which company, and where to sign in with this same email. */
export function inviteEmail({ inviter, company, url }: { inviter: string; company: string; url: string }): MailMessage {
  const who = inviter.trim() || 'A teammate';
  return {
    subject: `${who} invited you to ${company} on Prepwon`,
    html:
      `<p>${escapeHtml(who)} invited you to join <strong>${escapeHtml(company)}</strong> on Prepwon, where your team prepares for sales calls.</p>` +
      `<p><a href="${escapeHtml(url)}">Sign in with this email address</a> to join. We will send you a sign-in code; there is no password.</p>` +
      "<p>The invite works for 14 days. If you weren't expecting it, ignore this email.</p>",
    text: `${who} invited you to join ${company} on Prepwon, where your team prepares for sales calls. Sign in with this email address to join: ${url}\nWe will send you a sign-in code; there is no password. The invite works for 14 days. If you weren't expecting it, ignore this email.`,
  };
}

/** The email someone on the beta waitlist gets when an admin lets them in. */
export function betaApprovedEmail({ url }: { url: string }): MailMessage {
  return {
    subject: 'Your spot in the prepwon beta is open',
    html:
      '<p>You are in. Your spot in the prepwon beta is open.</p>' +
      `<p><a href="${escapeHtml(url)}">Sign in with this email address</a> to get started. We will send you a sign-in code; there is no password.</p>` +
      '<p>prepwon prepares you for every sales call: it researches the prospect, briefs you before the meeting and helps you follow up.</p>',
    text: `You are in. Your spot in the prepwon beta is open. Sign in with this email address to get started: ${url}\nWe will send you a sign-in code; there is no password.`,
  };
}

export function toSendMail(client: ToSendClient, from: Sender): SendMail {
  return async (email, { subject, html, text }) => {
    await client.send({ from, to: [{ email }], subject, html, text });
  };
}

/**
 * The mailer for other emails, chosen like the code mailer: toSend when
 * TOSEND_API_KEY is set, the log outside production, and an error in production.
 */
export function mailSenderFromEnv(env: Record<string, string | undefined>, options: MailEnvOptions = {}): SendMail {
  const apiKey = env.TOSEND_API_KEY;
  if (apiKey) {
    if (!env.MAIL_FROM) throw new Error('TOSEND_API_KEY is set but MAIL_FROM is not.');
    const client = options.client ? options.client(apiKey) : new ToSend({ apiKey });
    return toSendMail(client, parseSender(env.MAIL_FROM));
  }
  if (env.NODE_ENV === 'production') throw new Error('Email is not set up: set TOSEND_API_KEY and MAIL_FROM on the server.');
  const log = options.log ?? ((line: string) => console.log(line));
  return async (email, message) => log(`[mail] to ${email}: ${message.subject}`);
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
