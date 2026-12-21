import { join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import { adminEmailsFromEnv, BetaError, betaStore, type ControlDb, openControlDb, teamStore } from '../src/index.ts';
import { tempDir } from './helpers.ts';

const opened: ControlDb[] = [];
afterEach(() => {
  for (const db of opened.splice(0)) db.close();
});

async function setup() {
  const dir = tempDir();
  const control = openControlDb({ url: `file:${join(dir, 'control.db')}`, dataDir: join(dir, 'orgs') });
  opened.push(control);
  await control.migrate();
  await control.client.execute('CREATE TABLE auth_user (id TEXT PRIMARY KEY, email TEXT NOT NULL, name TEXT NOT NULL)');
  let clock = new Date('2026-12-21T12:00:00Z');
  const beta = betaStore(control.client, () => clock);
  return { control, beta, setClock: (d: Date) => (clock = d) };
}

describe('beta waitlist', () => {
  it('adds an email once, lower-cased, keeping the first website', async () => {
    const { beta } = await setup();
    const first = await beta.join(' Rep@Acme.test ', 'acme.test');
    expect(first).toMatchObject({ email: 'rep@acme.test', website: 'acme.test', status: 'waiting' });
    await beta.join('rep@acme.test', 'other.test');
    expect(await beta.list()).toHaveLength(1);
    expect((await beta.get('REP@acme.test'))?.website).toBe('acme.test');
  });

  it('fills in a website that was missing', async () => {
    const { beta } = await setup();
    await beta.join('rep@acme.test');
    expect((await beta.join('rep@acme.test', ' acme.test ')).website).toBe('acme.test');
  });

  it('refuses something that is not an email', async () => {
    const { beta } = await setup();
    await expect(beta.join('not-an-email')).rejects.toBeInstanceOf(BetaError);
  });

  it('keeps an approval when the person joins again', async () => {
    const { beta } = await setup();
    await beta.join('rep@acme.test');
    await beta.approve('rep@acme.test', 'admin@prepwon.test');
    expect((await beta.join('rep@acme.test')).status).toBe('approved');
  });

  it('records who decided and when, and lists by status', async () => {
    const { beta } = await setup();
    await beta.join('a@acme.test');
    await beta.join('b@acme.test');
    const approved = await beta.approve('A@acme.test', 'admin@prepwon.test');
    expect(approved).toMatchObject({ status: 'approved', decidedBy: 'admin@prepwon.test', decidedAt: '2026-12-21T12:00:00.000Z' });
    await beta.decline('b@acme.test', 'admin@prepwon.test');
    expect((await beta.list('approved')).map((s) => s.email)).toEqual(['a@acme.test']);
    expect((await beta.list('declined')).map((s) => s.email)).toEqual(['b@acme.test']);
    expect(await beta.list('waiting')).toEqual([]);
  });

  it('refuses to decide on an email that is not on the list', async () => {
    const { beta } = await setup();
    await expect(beta.approve('ghost@acme.test', 'admin@prepwon.test')).rejects.toBeInstanceOf(BetaError);
  });
});

describe('who may make an account', () => {
  it('lets in admins and approved emails, not waiting or declined ones', async () => {
    const { beta } = await setup();
    await beta.join('waiting@acme.test');
    await beta.join('yes@acme.test');
    await beta.join('no@acme.test');
    await beta.approve('yes@acme.test', 'admin');
    await beta.decline('no@acme.test', 'admin');
    const admins = adminEmailsFromEnv({ PREPWON_ADMIN_EMAILS: 'Boss@Prepwon.test, other@prepwon.test' });

    expect(await beta.canSignIn('boss@prepwon.test', admins)).toBe(true);
    expect(await beta.canSignIn('YES@acme.test', admins)).toBe(true);
    expect(await beta.canSignIn('waiting@acme.test', admins)).toBe(false);
    expect(await beta.canSignIn('no@acme.test', admins)).toBe(false);
    expect(await beta.canSignIn('stranger@acme.test', admins)).toBe(false);
  });

  it('lets in a teammate with a working invite, not an expired one', async () => {
    const { control, beta, setClock } = await setup();
    const org = await control.createOrg({ name: 'Acme Automation' });
    await teamStore(control.client, () => new Date('2026-12-21T12:00:00Z')).invite(org.id, 'sam@acme.test', 'member', 'u-owner');
    expect(await beta.canSignIn('sam@acme.test')).toBe(true);
    setClock(new Date('2027-01-10T12:00:00Z'));
    expect(await beta.canSignIn('sam@acme.test')).toBe(false);
  });

  it('reads no admins from an empty setting', () => {
    expect(adminEmailsFromEnv({}).size).toBe(0);
    expect([...adminEmailsFromEnv({ PREPWON_ADMIN_EMAILS: ' a@x.test  b@x.test,' })]).toEqual(['a@x.test', 'b@x.test']);
  });
});
