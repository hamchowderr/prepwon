import { join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import { type ControlDb, openControlDb, TeamError, teamStore } from '../src/index.ts';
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
  // Better Auth's user table, as its migration makes it (only the columns read here).
  await control.client.execute('CREATE TABLE auth_user (id TEXT PRIMARY KEY, email TEXT NOT NULL, name TEXT NOT NULL)');
  const user = async (id: string, email: string, name: string) =>
    control.client.execute({ sql: 'INSERT INTO auth_user (id, email, name) VALUES (?, ?, ?)', args: [id, email, name] });
  // After the owner joins (addMember stamps the real time), so members list in joining order whatever the hour.
  let clock = new Date(Date.now() + 60_000);
  const team = teamStore(control.client, () => clock);
  const org = await control.createOrg({ name: 'Acme Automation' });
  await user('u-owner', 'owner@acme.test', 'Olivia Owner');
  await control.addMember(org.id, 'u-owner', 'owner');
  return { control, team, org, user, setClock: (d: Date) => (clock = d) };
}

describe('team', () => {
  it('joins an invited email on sign-in, with the invited role, once', async () => {
    const { control, team, org, user } = await setup();
    const invite = await team.invite(org.id, '  Sam@Acme.test ', 'member', 'u-owner');
    expect(invite.email).toBe('sam@acme.test');
    expect((await team.invites(org.id)).map((i) => i.email)).toEqual(['sam@acme.test']);

    await user('u-sam', 'sam@acme.test', 'Sam Rivera');
    expect(await team.acceptInvites('u-sam', 'SAM@acme.test')).toEqual([org.id]);
    expect(await team.acceptInvites('u-sam', 'sam@acme.test')).toEqual([]);
    expect(await team.invites(org.id)).toEqual([]);
    expect((await control.orgsForUser('u-sam')).map((o) => [o.id, o.role])).toEqual([[org.id, 'member']]);
    expect((await team.members(org.id)).map((m) => [m.email, m.name, m.role])).toEqual([
      ['owner@acme.test', 'Olivia Owner', 'owner'],
      ['sam@acme.test', 'Sam Rivera', 'member'],
    ]);
  });

  it('renews an invite sent twice, refuses a teammate or a bad address, and lets an owner revoke it', async () => {
    const { team, org } = await setup();
    const first = await team.invite(org.id, 'sam@acme.test', 'member', 'u-owner');
    const again = await team.invite(org.id, 'sam@acme.test', 'owner', 'u-owner');
    expect(again.id).toBe(first.id);
    expect((await team.invites(org.id)).map((i) => i.role)).toEqual(['owner']);
    await expect(team.invite(org.id, 'owner@ACME.test', 'member', 'u-owner')).rejects.toThrow('owner@acme.test is already on your team.');
    await expect(team.invite(org.id, 'not-an-email', 'member', 'u-owner')).rejects.toBeInstanceOf(TeamError);
    await team.revokeInvite(org.id, first.id);
    expect(await team.invites(org.id)).toEqual([]);
    expect(await team.acceptInvites('u-sam', 'sam@acme.test')).toEqual([]);
  });

  it('lets an invite lapse after two weeks', async () => {
    const { team, org, setClock } = await setup();
    const sent = await team.invite(org.id, 'sam@acme.test', 'member', 'u-owner');
    setClock(new Date(Date.parse(sent.createdAt) + 14 * 24 * 3600_000 + 1000));
    expect(await team.invites(org.id)).toEqual([]);
    expect(await team.acceptInvites('u-sam', 'sam@acme.test')).toEqual([]);
  });

  it('keeps an existing member at their role when an older invite is accepted', async () => {
    const { control, team, org, user } = await setup();
    await team.invite(org.id, 'sam@acme.test', 'member', 'u-owner');
    await user('u-sam', 'sam@acme.test', 'Sam Rivera');
    await control.addMember(org.id, 'u-sam', 'owner');
    await team.acceptInvites('u-sam', 'sam@acme.test');
    expect((await control.orgsForUser('u-sam'))[0]?.role).toBe('owner');
  });

  it('always keeps one owner', async () => {
    const { control, team, org, user } = await setup();
    await expect(team.setRole(org.id, 'u-owner', 'member')).rejects.toThrow('at least one owner');
    await expect(team.removeMember(org.id, 'u-owner')).rejects.toThrow('at least one owner');
    await user('u-sam', 'sam@acme.test', 'Sam Rivera');
    await control.addMember(org.id, 'u-sam', 'member');
    await team.setRole(org.id, 'u-sam', 'owner');
    await team.setRole(org.id, 'u-owner', 'member');
    await team.removeMember(org.id, 'u-owner');
    expect((await team.members(org.id)).map((m) => [m.userId, m.role])).toEqual([['u-sam', 'owner']]);
    await expect(team.setRole(org.id, 'u-gone', 'owner')).rejects.toThrow('not on your team');
  });
});
