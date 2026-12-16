import { join } from 'node:path';

import { type AuthOptions, createAuth, migrateAuth, signedInUser } from '@prepwon/auth';
import { afterEach, describe, expect, it } from 'vitest';

import { authDatabase, type ControlDb, openControlDb } from '../src/index.ts';
import { tempDir } from './helpers.ts';

const SECRET = 'test-secret-that-is-at-least-32-characters-long';

const opened: ControlDb[] = [];
afterEach(() => {
  for (const db of opened.splice(0)) db.close();
});

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('Better Auth on the control database', () => {
  it('signs a user in with an emailed code and links them to an organisation', async () => {
    const dir = tempDir();
    const db = openControlDb({ url: `file:${join(dir, 'control.db')}`, dataDir: join(dir, 'orgs') });
    opened.push(db);
    await db.migrate();

    const sent: { email: string; code: string }[] = [];
    const options: AuthOptions = {
      database: authDatabase(db.client),
      secret: SECRET,
      baseURL: 'http://localhost:3000',
      sendCode: async (email, code) => {
        sent.push({ email, code });
      },
    };
    await migrateAuth(options);
    await migrateAuth(options);
    const auth = createAuth(options);

    await auth.api.sendVerificationOTP({ body: { email: 'rep@example.com', type: 'sign-in' } });
    await tick();
    expect(sent).toHaveLength(1);

    const res = await auth.api.signInEmailOTP({ body: { email: 'rep@example.com', otp: sent[0]!.code }, asResponse: true });
    expect(res.status).toBe(200);
    const cookie = res.headers.get('set-cookie')!.split(';')[0]!;
    const user = await signedInUser(auth, new Headers({ cookie }));
    expect(user?.email).toBe('rep@example.com');

    const { rows } = await db.client.execute({ sql: 'SELECT id FROM auth_user WHERE email = ?', args: ['rep@example.com'] });
    expect(rows.map((r) => r.id)).toEqual([user!.id]);

    const org = await db.createOrg({ name: 'Org A' });
    await db.addMember(org.id, user!.id, 'owner');
    expect((await db.orgsForUser(user!.id)).map((o) => [o.id, o.role])).toEqual([[org.id, 'owner']]);
  });
});
