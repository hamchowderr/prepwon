import { describe, expect, it } from 'vitest';
import type { SendEmailParams } from 'tosend';
import { betaApprovedEmail, codeEmail, inviteEmail, mailerFromEnv, mailSenderFromEnv, parseSender, toSendMailer } from '../src/index.ts';

function fakeClient() {
  const sent: SendEmailParams[] = [];
  const keys: string[] = [];
  return {
    sent,
    keys,
    factory: (apiKey: string) => {
      keys.push(apiKey);
      return { send: async (p: SendEmailParams) => (sent.push(p), { message_id: 'm1' }) };
    },
  };
}

describe('codeEmail', () => {
  it('puts the code in the subject, html and text', () => {
    const m = codeEmail('123456');
    expect(m.subject).toBe('123456 is your Prepwon sign-in code');
    expect(m.html).toContain('123456');
    expect(m.text).toContain('123456');
  });
});

describe('parseSender', () => {
  it('reads a name and address', () => {
    expect(parseSender('Prepwon <signin@example.com>')).toEqual({ name: 'Prepwon', email: 'signin@example.com' });
  });
  it('reads a bare address', () => {
    expect(parseSender(' signin@example.com ')).toEqual({ email: 'signin@example.com' });
  });
  it('refuses text that is not an address', () => {
    expect(() => parseSender('Prepwon')).toThrow(/not an email address/);
  });
});

describe('toSendMailer', () => {
  it('sends one email to the address with the code', async () => {
    const f = fakeClient();
    await toSendMailer(f.factory('k'), { email: 'signin@example.com', name: 'Prepwon' })('rep@example.com', '654321');
    expect(f.sent).toHaveLength(1);
    expect(f.sent[0]).toMatchObject({
      from: { email: 'signin@example.com', name: 'Prepwon' },
      to: [{ email: 'rep@example.com' }],
      subject: '654321 is your Prepwon sign-in code',
    });
  });
  it('passes on a send failure', async () => {
    const send = toSendMailer({ send: async () => { throw new Error('unauthorized'); } }, { email: 'a@example.com' });
    await expect(send('rep@example.com', '1')).rejects.toThrow('unauthorized');
  });
});

describe('mailerFromEnv', () => {
  it('uses toSend with the key and sender from the environment', async () => {
    const f = fakeClient();
    const send = mailerFromEnv({ NODE_ENV: 'production', TOSEND_API_KEY: 'tsend_x', MAIL_FROM: 'Prepwon <signin@example.com>' }, { client: f.factory });
    await send('rep@example.com', '111222');
    expect(f.keys).toEqual(['tsend_x']);
    expect(f.sent[0]?.from).toEqual({ name: 'Prepwon', email: 'signin@example.com' });
  });
  it('needs MAIL_FROM with a key', () => {
    expect(() => mailerFromEnv({ TOSEND_API_KEY: 'tsend_x' })).toThrow(/MAIL_FROM/);
  });
  it('refuses to start in production without a key', () => {
    expect(() => mailerFromEnv({ NODE_ENV: 'production' })).toThrow(/TOSEND_API_KEY/);
  });
  it('logs the code outside production without a key', async () => {
    const lines: string[] = [];
    await mailerFromEnv({ NODE_ENV: 'development' }, { log: (l) => lines.push(l) })('rep@example.com', '999000');
    expect(lines).toEqual(['[sign-in] code for rep@example.com: 999000']);
  });
});

describe('inviteEmail', () => {
  it('names the inviter, the company and the sign-in link, with html escaped', () => {
    const m = inviteEmail({ inviter: 'Sam <Lee>', company: 'Acme & Co', url: 'https://app.example.com/sign-in?email=a%40b.com' });
    expect(m.subject).toBe('Sam <Lee> invited you to Acme & Co on Prepwon');
    expect(m.html).toContain('Sam &lt;Lee&gt;');
    expect(m.html).toContain('Acme &amp; Co');
    expect(m.html).toContain('href="https://app.example.com/sign-in?email=a%40b.com"');
    expect(m.text).toContain('https://app.example.com/sign-in?email=a%40b.com');
  });
  it('falls back to "A teammate" when the inviter has no name', () => {
    expect(inviteEmail({ inviter: ' ', company: 'Acme', url: 'https://x.test' }).subject).toBe('A teammate invited you to Acme on Prepwon');
  });
});

describe('mailSenderFromEnv', () => {
  it('sends through toSend when a key and sender are set', async () => {
    const fake = fakeClient();
    const send = mailSenderFromEnv({ TOSEND_API_KEY: 'k1', MAIL_FROM: 'Prepwon <hi@example.com>' }, { client: fake.factory });
    await send('sam@example.com', { subject: 'S', html: '<p>H</p>', text: 'T' });
    expect(fake.keys).toEqual(['k1']);
    expect(fake.sent).toEqual([{ from: { name: 'Prepwon', email: 'hi@example.com' }, to: [{ email: 'sam@example.com' }], subject: 'S', html: '<p>H</p>', text: 'T' }]);
  });
  it('logs outside production when no key is set', async () => {
    const lines: string[] = [];
    const send = mailSenderFromEnv({}, { log: (l) => lines.push(l) });
    await send('sam@example.com', { subject: 'Hello', html: '', text: '' });
    expect(lines).toEqual(['[mail] to sam@example.com: Hello']);
  });
  it('refuses production without a key, and a key without a sender', () => {
    expect(() => mailSenderFromEnv({ NODE_ENV: 'production' })).toThrow(/Email is not set up/);
    expect(() => mailSenderFromEnv({ TOSEND_API_KEY: 'k' })).toThrow(/MAIL_FROM/);
  });
});

describe('betaApprovedEmail', () => {
  it('links to sign-in, escaped in the HTML', () => {
    const m = betaApprovedEmail({ url: 'https://app.example.com/sign-in?email=a%40b.com&x="1"' });
    expect(m.subject).toBe('Your spot in the prepwon beta is open');
    expect(m.html).toContain('href="https://app.example.com/sign-in?email=a%40b.com&amp;x=&quot;1&quot;"');
    expect(m.text).toContain('https://app.example.com/sign-in?email=a%40b.com');
  });
});
