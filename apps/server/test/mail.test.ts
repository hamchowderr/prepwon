import { describe, expect, it } from 'vitest';

import { codeEmail, crmMailer, mailerFromEnv } from '../src/mail.ts';

describe('crmMailer', () => {
  it('finds or adds the contact, then emails the code', async () => {
    const calls: unknown[][] = [];
    const send = crmMailer({
      ensureContact: async (email) => {
        calls.push(['ensureContact', email]);
        return '42';
      },
      sendEmail: async (...args) => {
        calls.push(['sendEmail', ...args]);
      },
    });
    await send('rep@example.com', '123456');
    const { subject, html } = codeEmail('123456');
    expect(subject).toContain('123456');
    expect(html).toContain('123456');
    expect(calls).toEqual([
      ['ensureContact', 'rep@example.com'],
      ['sendEmail', '42', subject, html],
    ]);
  });
});

describe('mailerFromEnv', () => {
  it('sends through FluentCRM when FLUENTCRM_AUTH is set', async () => {
    const paths: string[] = [];
    const fakeFetch: typeof fetch = async (input, init) => {
      const url = new URL(String(input));
      paths.push(`${init?.method} ${url.pathname.replace('/wp-json/fluent-crm/v2', '')}`);
      if (url.pathname.endsWith('/subscribers') && init?.method === 'GET') return Response.json({ subscribers: { data: [{ id: 7, email: 'rep@example.com' }] } });
      return Response.json({ message: 'sent' });
    };
    const send = mailerFromEnv({ FLUENTCRM_AUTH: 'user:pass', FLUENTCRM_URL: 'https://crm.example.com' }, { fetch: fakeFetch });
    await send('rep@example.com', '123456');
    expect(paths).toEqual(['GET /subscribers', 'POST /subscribers/7/emails/send']);
  });

  it('needs FLUENTCRM_URL with FLUENTCRM_AUTH', () => {
    expect(() => mailerFromEnv({ FLUENTCRM_AUTH: 'user:pass' })).toThrow(/FLUENTCRM_URL/);
  });

  it('logs the code outside production', async () => {
    const lines: string[] = [];
    await mailerFromEnv({ NODE_ENV: 'development' }, { log: (l) => lines.push(l) })('rep@example.com', '123456');
    expect(lines).toEqual(['[sign-in] code for rep@example.com: 123456']);
  });

  it('refuses to send in production without FLUENTCRM_AUTH, and logs nothing', async () => {
    const lines: string[] = [];
    const send = mailerFromEnv({ NODE_ENV: 'production' }, { log: (l) => lines.push(l) });
    await expect(send('rep@example.com', '123456')).rejects.toThrow(/FLUENTCRM_AUTH/);
    expect(lines).toEqual([]);
  });
});
