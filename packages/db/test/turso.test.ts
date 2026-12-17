import { join } from 'node:path';

import { createClient as createTursoClient } from '@tursodatabase/api';
import { afterAll, describe, expect, it, vi } from 'vitest';

import { type ControlDb, openControlDb, orgDbOptionsFromEnv, type TursoDatabases, tursoDbName, tursoOrgDbProvisioner } from '../src/index.ts';
import { tempDir } from './helpers.ts';

const fakeDatabases = (create: TursoDatabases['create']): TursoDatabases & { get: ReturnType<typeof vi.fn> } => ({
  create: vi.fn(create),
  get: vi.fn(async (name: string) => ({ hostname: `${name}-acme.turso.io` })),
});

describe('Turso database names', () => {
  it('are prepwon-org-<id>, lower case and at most 64 characters', () => {
    expect(tursoDbName('3F2504E0-4F89-11D3-9A0C-0305E82C3301')).toBe('prepwon-org-3f2504e0-4f89-11d3-9a0c-0305e82c3301');
    expect(tursoDbName('a_b')).toBe('prepwon-org-a-b');
    expect(() => tursoDbName('x'.repeat(60))).toThrow(/too long/);
  });
});

describe('the Turso provisioner', () => {
  it('creates the database in the group and returns its libsql URL', async () => {
    const databases = fakeDatabases(async (name) => ({ hostname: `${name}-acme.turso.io` }));
    const provision = tursoOrgDbProvisioner({ org: 'acme', apiToken: 't', group: 'orgs', databases });
    expect(await provision('org1')).toBe('libsql://prepwon-org-org1-acme.turso.io');
    expect(databases.create).toHaveBeenCalledWith('prepwon-org-org1', { group: 'orgs' });
  });

  it('reuses a database an earlier attempt made (409)', async () => {
    const databases = fakeDatabases(async () => {
      throw Object.assign(new Error('database already exists'), { status: 409 });
    });
    const provision = tursoOrgDbProvisioner({ org: 'acme', apiToken: 't', group: 'orgs', databases });
    expect(await provision('org1')).toBe('libsql://prepwon-org-org1-acme.turso.io');
    expect(databases.get).toHaveBeenCalledWith('prepwon-org-org1');
  });

  it('passes any other failure on, so sign-up fails instead of saving an org with no database', async () => {
    const databases = fakeDatabases(async () => {
      throw Object.assign(new Error('quota'), { status: 403 });
    });
    await expect(tursoOrgDbProvisioner({ org: 'acme', apiToken: 't', group: 'orgs', databases })('org1')).rejects.toThrow('quota');
    expect(databases.get).not.toHaveBeenCalled();
  });
});

describe('where organisation databases live', () => {
  it('is files under PREPWON_DATA_DIR unless PREPWON_ORG_DB=turso', () => {
    expect(orgDbOptionsFromEnv({})).toEqual({ dataDir: './data/orgs' });
    expect(orgDbOptionsFromEnv({ PREPWON_DATA_DIR: '/data/orgs', PREPWON_ORG_DB: 'file' })).toEqual({ dataDir: '/data/orgs' });
  });

  it('is Turso with the flag on, opened with the group token', () => {
    const options = orgDbOptionsFromEnv({ PREPWON_ORG_DB: 'turso', TURSO_ORG: 'acme', TURSO_API_TOKEN: 'api', TURSO_GROUP_TOKEN: 'group' });
    expect(options.orgAuthToken).toBe('group');
    expect(options.provisionOrgDb).toBeTypeOf('function');
    expect(options.dataDir).toBeUndefined();
  });

  it('names what is missing when the flag is on', () => {
    expect(() => orgDbOptionsFromEnv({ PREPWON_ORG_DB: 'turso', TURSO_ORG: 'acme' })).toThrow('PREPWON_ORG_DB=turso needs TURSO_API_TOKEN, TURSO_GROUP_TOKEN.');
  });
});

/**
 * Against a real Turso organisation: skipped unless TURSO_TEST_ORG, TURSO_TEST_API_TOKEN
 * and TURSO_TEST_GROUP_TOKEN are set. Makes one database and deletes it afterwards.
 */
const live = process.env.TURSO_TEST_ORG && process.env.TURSO_TEST_API_TOKEN && process.env.TURSO_TEST_GROUP_TOKEN;
describe.skipIf(!live)('a new organisation on Turso (live)', () => {
  const made: string[] = [];
  let control: ControlDb | undefined;
  afterAll(async () => {
    control?.close();
    const turso = createTursoClient({ org: process.env.TURSO_TEST_ORG!, token: process.env.TURSO_TEST_API_TOKEN! });
    for (const name of made) await turso.databases.delete(name).catch(() => {});
  });

  it('gets its own Turso database with the org tables, and a second org gets another', async () => {
    const dir = tempDir();
    control = openControlDb({
      url: `file:${join(dir, 'control.db')}`,
      ...orgDbOptionsFromEnv({
        PREPWON_ORG_DB: 'turso',
        TURSO_ORG: process.env.TURSO_TEST_ORG,
        TURSO_API_TOKEN: process.env.TURSO_TEST_API_TOKEN,
        TURSO_GROUP_TOKEN: process.env.TURSO_TEST_GROUP_TOKEN,
        TURSO_GROUP: process.env.TURSO_TEST_GROUP,
      }),
    });
    await control.migrate();
    const a = await control.createOrg({ name: 'Live Org A' });
    made.push(tursoDbName(a.id));
    const b = await control.createOrg({ name: 'Live Org B' });
    made.push(tursoDbName(b.id));

    expect(a.dbUrl).toMatch(/^libsql:\/\/prepwon-org-.+\.turso\.io$/);
    expect(b.dbUrl).not.toBe(a.dbUrl);
    const db = await control.openOrgDb(a.id);
    const { rows } = await db.execute("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'bookings'");
    expect(rows).toHaveLength(1);
  }, 120_000);
});
