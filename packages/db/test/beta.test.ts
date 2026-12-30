import { join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import {
  adminEmailsFromEnv,
  BETA_QUESTIONS,
  type BetaSignup,
  betaStore,
  type ControlDb,
  isBetaError,
  openControlDb,
  rankWaiting,
  teamStore,
} from '../src/index.ts';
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

  it('reads both former agency choices, sent or saved, as Automation & AI Agency', async () => {
    const { beta, control } = await setup();
    expect(Object.values(BETA_QUESTIONS.builds).filter((label) => /automation/i.test(label))).toEqual(['Automation & AI Agency']);
    for (const former of ['automation-agency', 'ai-automation-agency']) {
      const email = `${former}@acme.test`;
      expect(await beta.join(email, null, null, { builds: former })).toMatchObject({ builds: 'automation-ai-agency' });
      await control.client.execute({ sql: 'UPDATE beta_signups SET builds = ? WHERE email = ?', args: [former, email] });
      expect(await beta.get(email)).toMatchObject({ builds: 'automation-ai-agency' });
    }
  });

  it('keeps the beta form answers that are listed choices and drops the rest', async () => {
    const { beta } = await setup();
    const signup = await beta.join('rep@acme.test', 'acme.test', null, { builds: 'solo-builder', calls: '6-20', crm: 'notacrm' });
    expect(signup).toMatchObject({ builds: 'solo-builder', calls: '6-20', crm: null });
    // Joining again fills in only what was missing.
    const again = await beta.join('rep@acme.test', null, null, { builds: 'voice-ai-agency', crm: 'none' });
    expect(again).toMatchObject({ builds: 'solo-builder', calls: '6-20', crm: 'none' });
  });

  it('keeps every choice the form offers for what someone builds', async () => {
    const { beta } = await setup();
    const choices = ['automation-ai-agency', 'voice-ai-agency', 'website-crm-agency', 'solo-builder', 'agency-sales-team', 'other'];
    expect(Object.keys(BETA_QUESTIONS.builds).sort()).toEqual([...choices].sort());
    for (const builds of choices) expect(await beta.join(`${builds}@acme.test`, null, null, { builds })).toMatchObject({ builds });
  });

  it('joins without answers as before', async () => {
    const { beta } = await setup();
    expect(await beta.join('rep@acme.test')).toMatchObject({ builds: null, calls: null, crm: null, status: 'waiting' });
  });

  it('fills in a website that was missing', async () => {
    const { beta } = await setup();
    await beta.join('rep@acme.test');
    expect((await beta.join('rep@acme.test', ' acme.test ')).website).toBe('acme.test');
  });

  it('refuses something that is not an email', async () => {
    const { beta } = await setup();
    await expect(beta.join('not-an-email')).rejects.toSatisfy(isBetaError);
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
    await expect(beta.approve('ghost@acme.test', 'admin@prepwon.test')).rejects.toSatisfy(isBetaError);
  });
});

describe('waitlist places and referrals', () => {
  async function joinMany(beta: Awaited<ReturnType<typeof setup>>['beta'], setClock: (d: Date) => void, count: number) {
    for (let i = 1; i <= count; i++) {
      setClock(new Date(Date.UTC(2026, 11, 21, 12, i)));
      await beta.join(`p${i}@acme.test`);
    }
  }

  it('gives each person a share code and keeps it when they join again', async () => {
    const { beta } = await setup();
    const first = await beta.join('rep@acme.test');
    expect(first.referralCode).toMatch(/^[a-z0-9]{8}$/);
    expect((await beta.join('rep@acme.test')).referralCode).toBe(first.referralCode);
    expect((await beta.join('other@acme.test')).referralCode).not.toBe(first.referralCode);
  });

  it('puts people in join order', async () => {
    const { beta, setClock } = await setup();
    await joinMany(beta, setClock, 3);
    expect((await beta.queue()).map((p) => [p.signup.email, p.place])).toEqual([
      ['p1@acme.test', 1],
      ['p2@acme.test', 2],
      ['p3@acme.test', 3],
    ]);
  });

  it('moves someone up 5 places for each friend who joins with their code', async () => {
    const { beta, setClock } = await setup();
    await joinMany(beta, setClock, 10);
    const code = (await beta.get('p10@acme.test'))!.referralCode!;
    expect((await beta.placeOf('p10@acme.test'))?.place).toBe(10);
    setClock(new Date('2026-12-21T13:00:00Z'));
    const friend = await beta.join('friend@acme.test', null, code.toUpperCase());
    expect(friend.referredBy).toBe(code);
    expect(await beta.placeOf('p10@acme.test')).toMatchObject({ place: 5, friends: 1 });
    await beta.join('friend2@acme.test', null, code);
    expect((await beta.placeOf('p10@acme.test'))?.place).toBe(1);
  });

  it('credits nobody for an unknown code, your own code, or a second join', async () => {
    const { beta, setClock } = await setup();
    await joinMany(beta, setClock, 3);
    const code = (await beta.get('p3@acme.test'))!.referralCode!;
    expect((await beta.join('stranger@acme.test', null, 'nosuchcode')).referredBy).toBeNull();
    expect((await beta.join('p3@acme.test', null, code)).referredBy).toBeNull();
    expect((await beta.join('p1@acme.test', null, code)).referredBy).toBeNull();
    expect(await beta.placeOf('p3@acme.test')).toMatchObject({ place: 3, friends: 0 });
  });

  it('leaves approved and declined people out of the line', async () => {
    const { beta, setClock } = await setup();
    await joinMany(beta, setClock, 3);
    await beta.approve('p1@acme.test', 'admin');
    expect(await beta.placeOf('p1@acme.test')).toBeNull();
    expect((await beta.placeOf('p2@acme.test'))?.place).toBe(1);
  });

  it('puts someone who moved up ahead of the person already at that place', () => {
    const row = (email: string): BetaSignup => ({
      email, website: null, status: 'waiting', createdAt: '', decidedAt: null, decidedBy: null, referralCode: null, referredBy: null, builds: null, calls: null, crm: null,
    });
    // f joined 6th; one friend moves it up 5 places, ahead of a.
    const ranked = rankWaiting([
      { signup: row('a'), friends: 0 },
      { signup: row('b'), friends: 0 },
      { signup: row('c'), friends: 0 },
      { signup: row('d'), friends: 0 },
      { signup: row('e'), friends: 0 },
      { signup: row('f'), friends: 1 },
    ]);
    expect(ranked.map((p) => p.signup.email)).toEqual(['f', 'a', 'b', 'c', 'd', 'e']);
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

describe('sharing once in the app', () => {
  it('keeps the waitlist link after someone is let in, and still counts friends', async () => {
    const { beta } = await setup();
    const { referralCode } = await beta.join('rep@acme.test');
    await beta.join('early@acme.test', null, referralCode);
    await beta.approve('rep@acme.test', 'admin');
    expect((await beta.join('friend@acme.test', null, referralCode)).referredBy).toBe(referralCode);
    expect(await beta.shareOf('Rep@Acme.test')).toEqual({ code: referralCode, friends: 2 });
  });

  it('gives a link to someone who never waited, without putting them on the waitlist', async () => {
    const { beta } = await setup();
    const share = await beta.shareOf('teammate@acme.test');
    expect(share).toEqual({ code: expect.stringMatching(/^[a-z0-9]{8}$/), friends: 0 });
    expect(await beta.shareOf('teammate@acme.test')).toEqual(share);
    expect(await beta.list()).toEqual([]);
    expect((await beta.join('friend@acme.test', null, share.code)).referredBy).toBe(share.code);
    expect((await beta.shareOf('teammate@acme.test')).friends).toBe(1);
  });

  it('counts links from before and after joining the waitlist', async () => {
    const { beta } = await setup();
    const before = await beta.shareOf('rep@acme.test');
    const after = (await beta.join('rep@acme.test')).referralCode!;
    await beta.join('one@acme.test', null, before.code);
    await beta.join('two@acme.test', null, after);
    expect(await beta.shareOf('rep@acme.test')).toEqual({ code: after, friends: 2 });
    expect((await beta.join('rep2@acme.test', null, before.code)).referredBy).toBe(before.code);
  });

  it('credits a friend who signs up directly, once', async () => {
    const { beta } = await setup();
    const rep = await beta.shareOf('rep@acme.test');
    const other = await beta.shareOf('other@acme.test');
    expect(await beta.creditSignUp('friend@acme.test', rep.code.toUpperCase())).toBe(true);
    expect(await beta.creditSignUp('friend@acme.test', other.code)).toBe(false);
    expect((await beta.shareOf('rep@acme.test')).friends).toBe(1);
    expect((await beta.shareOf('other@acme.test')).friends).toBe(0);
  });

  it('credits nobody for an unknown code, your own, or someone the waitlist already has', async () => {
    const { beta } = await setup();
    const rep = await beta.shareOf('rep@acme.test');
    await beta.join('waited@acme.test');
    expect(await beta.creditSignUp('friend@acme.test', 'nosuchcode')).toBe(false);
    expect(await beta.creditSignUp('friend@acme.test', "' OR 1=1")).toBe(false);
    expect(await beta.creditSignUp('rep@acme.test', rep.code)).toBe(false);
    expect(await beta.creditSignUp('waited@acme.test', rep.code)).toBe(false);
    expect((await beta.shareOf('rep@acme.test')).friends).toBe(0);
  });
});
