import type { SendCode } from '@prepwon/auth';
import { FluentCrm } from '@prepwon/crm';

/** What sending a code needs from the CRM. */
export type CodeMailCrm = Pick<FluentCrm, 'ensureContact' | 'sendEmail'>;

export function codeEmail(code: string): { subject: string; html: string } {
  return {
    subject: `${code} is your Prepwon sign-in code`,
    html:
      '<p>Your sign-in code is:</p>' +
      `<p style="font-size:28px;font-weight:700;letter-spacing:4px">${code}</p>` +
      "<p>It works once and expires in 10 minutes. If you didn't try to sign in, ignore this email.</p>",
  };
}

/**
 * Sends sign-in codes through the CRM's "send email to contact". A new address
 * becomes a transactional contact (no marketing consent).
 */
export function crmMailer(crm: CodeMailCrm): SendCode {
  return async (email, code) => {
    const contactId = await crm.ensureContact(email);
    const { subject, html } = codeEmail(code);
    await crm.sendEmail(contactId, subject, html);
  };
}

/**
 * The mailer for this environment: FluentCRM when FLUENTCRM_AUTH is set
 * (a WordPress application password, `user:password`, with FLUENTCRM_URL).
 * Without it, codes are logged outside production and refused in production.
 */
export function mailerFromEnv(
  env: NodeJS.ProcessEnv = process.env,
  options: { fetch?: typeof fetch; log?: (line: string) => void } = {},
): SendCode {
  const auth = env.FLUENTCRM_AUTH;
  if (auth) {
    const url = env.FLUENTCRM_URL;
    if (!url) throw new Error('FLUENTCRM_AUTH is set but FLUENTCRM_URL is not.');
    return crmMailer(new FluentCrm({ url, auth, fetch: options.fetch }));
  }
  const log = options.log ?? ((line: string) => console.log(line));
  return async (email, code) => {
    if (env.NODE_ENV === 'production') throw new Error('Sign-in email needs FLUENTCRM_AUTH.');
    log(`[sign-in] code for ${email}: ${code}`);
  };
}
