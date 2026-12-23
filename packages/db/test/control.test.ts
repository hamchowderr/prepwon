import { existsSync } from 'node:fs';
import { join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import { type ControlDb, fileOrgDbProvisioner, ORG_MIGRATIONS, openControlDb } from '../src/index.ts';
import { BUSY_TIMEOUT_MS } from '../src/control.ts';
import { tempDir } from './helpers.ts';

const opened: ControlDb[] = [];
afterEach(() => {
  for (const db of opened.splice(0)) db.close();
});

async function control(options: Partial<Parameters<typeof openControlDb>[0]> = {}) {
  const dir = tempDir();
  const db = openControlDb({ url: `file:${join(dir, 'control.db')}`, dataDir: join(dir, 'orgs'), ...options });
  opened.push(db);
  await db.migrate();
  return { db, dir };
}

const booking = (id: string, email: string) => ({
  sql: `INSERT INTO bookings (id, created_at, payload, prospect_email, prospect_website, meeting_url, starts_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)`,
  args: [id, '2026-12-16T00:00:00.000Z', JSON.stringify({ id }), email, 'https://example.com', 'https://meet.example.com/x', '2026-12-17T17:00:00.000Z'],
});

describe('organisations', () => {
  it('gives each organisation its own database, and rows stay apart', async () => {
    const { db, dir } = await control();
    const a = await db.createOrg({ name: 'Org A', website: 'https://a.example.com' });
    const b = await db.createOrg({ name: 'Org B' });

    expect(a.dbUrl).not.toBe(b.dbUrl);
    expect(a.dbUrl).toBe(`file:${join(dir, 'orgs', `org-${a.id}.db`)}`);
    expect(existsSync(join(dir, 'orgs', `org-${a.id}.db`))).toBe(true);
    expect(existsSync(join(dir, 'orgs', `org-${b.id}.db`))).toBe(true);

    const dbA = await db.openOrgDb(a.id);
    const dbB = await db.openOrgDb(b.id);
    await dbA.execute(booking('booking-a', 'a@example.com'));
    await dbB.execute(booking('booking-b', 'b@example.com'));

    const idsA = (await dbA.execute('SELECT id FROM bookings')).rows.map((r) => r.id);
    const idsB = (await dbB.execute('SELECT id FROM bookings')).rows.map((r) => r.id);
    expect(idsA).toEqual(['booking-a']);
    expect(idsB).toEqual(['booking-b']);
  });

  it('stores, finds and lists organisations', async () => {
    const { db } = await control();
    const a = await db.createOrg({ name: 'Org A', website: 'https://a.example.com' });
    const b = await db.createOrg({ name: 'Org B' });

    expect(await db.getOrg(a.id)).toEqual(a);
    expect(b.website).toBeNull();
    expect(await db.getOrg('missing')).toBeNull();
    expect((await db.listOrgs()).map((o) => o.id).sort()).toEqual([a.id, b.id].sort());
  });

  it('caches the organisation client and refuses an unknown organisation', async () => {
    const { db } = await control();
    const a = await db.createOrg({ name: 'Org A' });
    expect(await db.openOrgDb(a.id)).toBe(await db.openOrgDb(a.id));
    await expect(db.openOrgDb('missing')).rejects.toThrow(/No organisation missing/);
  });

  it('reopens an organisation database from a fresh control client', async () => {
    const dir = tempDir();
    const url = `file:${join(dir, 'control.db')}`;
    const first = openControlDb({ url, dataDir: join(dir, 'orgs') });
    await first.migrate();
    const a = await first.createOrg({ name: 'Org A' });
    await (await first.openOrgDb(a.id)).execute(booking('kept', 'a@example.com'));
    first.close();

    const second = openControlDb({ url });
    opened.push(second);
    const rows = (await (await second.openOrgDb(a.id)).execute('SELECT id FROM bookings')).rows;
    expect(rows.map((r) => r.id)).toEqual(['kept']);
  });

  it('rejects a booking payload that is not JSON', async () => {
    const { db } = await control();
    const a = await db.createOrg({ name: 'Org A' });
    const bad = booking('x', 'a@example.com');
    bad.args[2] = 'not json';
    await expect((await db.openOrgDb(a.id)).execute(bad)).rejects.toThrow();
  });

  it('uses the given provisioner, and has none without dataDir', async () => {
    const dir = tempDir();
    const calls: string[] = [];
    const files = fileOrgDbProvisioner(join(dir, 'custom'));
    const { db } = await control({
      dataDir: undefined,
      provisionOrgDb: async (orgId) => {
        calls.push(orgId);
        return files(orgId);
      },
    });
    const a = await db.createOrg({ name: 'Org A' });
    expect(calls).toEqual([a.id]);
    expect(a.dbUrl).toContain(join(dir, 'custom'));

    const { db: bare } = await control({ dataDir: undefined });
    await expect(bare.createOrg({ name: 'Org B' })).rejects.toThrow(/dataDir/);
    expect(await bare.listOrgs()).toEqual([]);
  });
});

describe('membership', () => {
  it('links users to organisations with a role', async () => {
    const { db } = await control();
    const a = await db.createOrg({ name: 'Org A' });
    const b = await db.createOrg({ name: 'Org B' });

    await db.addMember(a.id, 'user-1', 'owner');
    await db.addMember(b.id, 'user-1', 'member');
    await db.addMember(b.id, 'user-2', 'owner');

    const forUser1 = await db.orgsForUser('user-1');
    expect(forUser1.map((o) => [o.id, o.role]).sort()).toEqual([[a.id, 'owner'], [b.id, 'member']].sort());
    expect((await db.orgsForUser('user-2')).map((o) => o.id)).toEqual([b.id]);
    expect(await db.orgsForUser('nobody')).toEqual([]);
  });

  it('changes a role on a second add', async () => {
    const { db } = await control();
    const a = await db.createOrg({ name: 'Org A' });
    await db.addMember(a.id, 'user-1', 'member');
    await db.addMember(a.id, 'user-1', 'owner');
    expect((await db.orgsForUser('user-1')).map((o) => o.role)).toEqual(['owner']);
  });

  it('refuses an unknown role', async () => {
    const { db } = await control();
    const a = await db.createOrg({ name: 'Org A' });
    await expect(db.addMember(a.id, 'user-1', 'admin' as never)).rejects.toThrow();
  });

  it('refuses membership of an unknown organisation', async () => {
    const { db } = await control();
    await expect(db.addMember('missing', 'user-1', 'member')).rejects.toThrow(/FOREIGN KEY/);
  });
});

describe('bookings secret', () => {
  it('has none until set, then accepts only the secret it returned', async () => {
    const { db } = await control();
    const a = await db.createOrg({ name: 'Org A' });
    const b = await db.createOrg({ name: 'Org B' });

    expect(await db.checkBookingsSecret(a.id, 'anything')).toBe(false);

    const secret = await db.setBookingsSecret(a.id);
    expect(secret.length).toBeGreaterThanOrEqual(40);
    expect(await db.checkBookingsSecret(a.id, secret)).toBe(true);
    expect(await db.checkBookingsSecret(a.id, `${secret}x`)).toBe(false);
    expect(await db.checkBookingsSecret(a.id, '')).toBe(false);
    expect(await db.checkBookingsSecret(b.id, secret)).toBe(false);
    expect(await db.checkBookingsSecret('missing', secret)).toBe(false);
  });

  it('stores only a hash, and a new secret replaces the old one', async () => {
    const { db } = await control();
    const a = await db.createOrg({ name: 'Org A' });
    const first = await db.setBookingsSecret(a.id);
    const { rows } = await db.client.execute({ sql: 'SELECT bookings_secret FROM orgs WHERE id = ?', args: [a.id] });
    expect(rows[0]!.bookings_secret).toMatch(/^[0-9a-f]{64}$/);
    expect(rows[0]!.bookings_secret).not.toContain(first);

    const second = await db.setBookingsSecret(a.id);
    expect(second).not.toBe(first);
    expect(await db.checkBookingsSecret(a.id, first)).toBe(false);
    expect(await db.checkBookingsSecret(a.id, second)).toBe(true);
    expect(await db.getOrg(a.id)).not.toHaveProperty('bookingsSecret');
  });

  it('refuses a secret for an unknown organisation', async () => {
    const { db } = await control();
    await expect(db.setBookingsSecret('missing')).rejects.toThrow(/No organisation missing/);
  });
});

describe('shared database files', () => {
  it('waits for another process’s write lock instead of failing with SQLITE_BUSY', async () => {
    const { spawn } = await import('node:child_process');
    const { dir } = await control();
    const file = join(dir, 'control.db');
    const db = openControlDb({ url: `file:${file}`, dataDir: join(dir, 'orgs') });
    opened.push(db);

    // A second process (like the web app beside the API server) holds the write lock for 400 ms.
    // It waits for locks the way openControlDb does; with libsql's default of 0, its own COMMIT
    // fails whenever this process is reading the file at that moment.
    const holder = spawn(process.execPath, [
      '-e',
      `const Database = require('libsql');
       const db = new Database(process.argv[1], { timeout: Number(process.argv[2]) });
       db.exec('BEGIN IMMEDIATE');
       console.log('locked');
       Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 400);
       db.exec('COMMIT');`,
      file,
      String(BUSY_TIMEOUT_MS),
    ], { cwd: dir, env: { ...process.env, NODE_PATH: join(import.meta.dirname, '../../../node_modules') } });
    const exited = new Promise((resolve) => holder.on('exit', resolve));
    await new Promise<void>((resolve, reject) => {
      holder.stdout.on('data', (chunk) => String(chunk).includes('locked') && resolve());
      holder.on('exit', (code) => reject(new Error(`lock holder exited ${code}`)));
    });

    await expect(db.createOrg({ name: 'Waits' })).resolves.toMatchObject({ name: 'Waits' });
    expect(await exited).toBe(0);
  });
});

describe('org database migrations', () => {
  it('brings a company made before a release up to the current schema when it is next opened', async () => {
    const { db, dir } = await control();
    const org = await db.createOrg({ name: 'Early Org' });
    const orgDb = await db.openOrgDb(org.id);
    // Make it look like it was created before the last change of schema shipped; later ones only change rows, and run again.
    const last = ORG_MIGRATIONS.reduce((at, m, i) => (/^\s*(ALTER|CREATE) /.test(m) ? i : at), 0);
    const sql = ORG_MIGRATIONS[last]!.trim();
    const [, table, column] = /^ALTER TABLE (\w+) ADD COLUMN (\w+)/.exec(sql) ?? [];
    const [, kind, name] = /^CREATE (TABLE|INDEX) (\w+)/.exec(sql) ?? [];
    const [, from, to] = /^ALTER TABLE (\w+) RENAME TO (\w+)/.exec(sql) ?? [];
    await orgDb.execute(to ? `ALTER TABLE ${to} RENAME TO ${from}` : column ? `ALTER TABLE ${table} DROP COLUMN ${column}` : `DROP ${kind} ${name}`);
    const made = async (client: typeof orgDb) => {
      const { rows } = await client.execute(
        column
          ? { sql: 'SELECT count(*) AS n FROM pragma_table_info(?) WHERE name = ?', args: [table!, column] }
          : { sql: 'SELECT count(*) AS n FROM sqlite_master WHERE name = ?', args: [to ?? name!] },
      );
      return Number(rows[0]!.n);
    };
    expect(await made(orgDb)).toBe(0);
    await orgDb.execute({ sql: 'DELETE FROM schema_migrations WHERE id >= ?', args: [last] });
    db.close();

    // A fresh process opens it: the missing migration is applied, once.
    const again = openControlDb({ url: `file:${join(dir, 'control.db')}`, dataDir: join(dir, 'orgs') });
    opened.push(again);
    const [a, b] = await Promise.all([again.openOrgDb(org.id), again.openOrgDb(org.id)]);
    expect(a).toBe(b);
    expect(await made(a)).toBe(1);
    const applied = await a.execute('SELECT count(*) AS n FROM schema_migrations');
    expect(Number(applied.rows[0]!.n)).toBe(ORG_MIGRATIONS.length);
    await expect(again.openOrgDb('missing')).rejects.toThrow('No organisation missing.');
  });
});
