import { createHash } from 'node:crypto';
import { join } from 'node:path';

import { createClient } from '@libsql/client';
import { PLAYBOOK_TEMPLATES } from '@prepwon/domain';
import { afterEach, describe, expect, it } from 'vitest';

import { CONTROL_MIGRATIONS, migrate, ORG_MIGRATIONS } from '../src/index.ts';
import { withoutComments } from '../src/migrate.ts';
import { tempDir } from './helpers.ts';

const clients: { close(): void }[] = [];
afterEach(() => {
  for (const c of clients.splice(0)) c.close();
});

function open(dir: string, name = 'test.db') {
  const client = createClient({ url: `file:${join(dir, name)}` });
  clients.push(client);
  return client;
}

async function schema(client: ReturnType<typeof createClient>) {
  const { rows } = await client.execute("SELECT type, name, sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' ORDER BY name");
  return rows.map((r) => ({ ...r }));
}

describe('migrate', () => {
  for (const [label, list] of [
    ['control', CONTROL_MIGRATIONS],
    ['org', ORG_MIGRATIONS],
  ] as const) {
    it(`applies the ${label} list once; a second run changes nothing`, async () => {
      const client = open(tempDir());
      expect(await migrate(client, list)).toBe(list.length);
      const first = await schema(client);
      const applied = await client.execute('SELECT id, sql, applied_at FROM schema_migrations ORDER BY id');

      expect(await migrate(client, list)).toBe(0);
      expect(await schema(client)).toEqual(first);
      expect((await client.execute('SELECT id, sql, applied_at FROM schema_migrations ORDER BY id')).rows).toEqual(applied.rows);
    });
  }

  it('applies only statements appended since the last run', async () => {
    const client = open(tempDir());
    const list = ['CREATE TABLE t (id TEXT PRIMARY KEY)'];
    await migrate(client, list);
    await client.execute("INSERT INTO t (id) VALUES ('kept')");

    expect(await migrate(client, [...list, 'ALTER TABLE t ADD COLUMN note TEXT'])).toBe(1);
    const { rows } = await client.execute('SELECT id, note FROM t');
    expect(rows.map((r) => ({ ...r }))).toEqual([{ id: 'kept', note: null }]);
  });

  it('keeps every chat link when Discord joins the chat apps, and takes Discord after', async () => {
    const before = (list: readonly string[], table: string) => list.slice(0, list.findIndex((s) => s.startsWith(`CREATE TABLE ${table}_next`)));
    const dir = tempDir();
    const control = open(dir, 'control.db');
    await migrate(control, before(CONTROL_MIGRATIONS, 'notice_links'));
    const link = (hash: string, platform: string) => ({ sql: 'INSERT INTO notice_links (code_hash, org_id, user_id, platform, expires_at) VALUES (?, ?, ?, ?, ?)', args: [hash, 'o', 'u', platform, 'later'] });
    await control.execute(link('h1', 'teams'));
    await expect(control.execute(link('h2', 'discord'))).rejects.toThrow(/CHECK/);
    await migrate(control, CONTROL_MIGRATIONS);
    await control.execute(link('h2', 'discord'));
    expect((await control.execute('SELECT code_hash, platform FROM notice_links ORDER BY code_hash')).rows.map((r) => [r.code_hash, r.platform])).toEqual([['h1', 'teams'], ['h2', 'discord']]);

    const org = open(dir, 'org.db');
    await migrate(org, before(ORG_MIGRATIONS, 'notice_channels'));
    const channel = (platform: string) => ({ sql: "INSERT INTO notice_channels (user_id, platform, destination, install, label, created_at) VALUES ('u', ?, 'd', 'T1', 'Sam', 'now')", args: [platform] });
    await org.execute(channel('slack'));
    await migrate(org, ORG_MIGRATIONS);
    await org.execute(channel('discord'));
    // One link per person and app still holds.
    await expect(org.execute(channel('slack'))).rejects.toThrow(/UNIQUE/);
    expect((await org.execute('SELECT * FROM notice_channels ORDER BY platform')).rows.map((r) => ({ ...r }))).toEqual(
      ['discord', 'slack'].map((platform) => ({ user_id: 'u', platform, destination: 'd', install: 'T1', label: 'Sam', created_at: 'now' })),
    );
  });

  it('keeps every deal when no-shows and poor fits join the outcomes', async () => {
    const client = open(tempDir());
    await migrate(client, ORG_MIGRATIONS.slice(0, ORG_MIGRATIONS.findIndex((s) => s.startsWith('CREATE TABLE deals_next'))));
    const add = async (id: string, stage: string, value: number | null = null) => {
      await client.execute({ sql: "INSERT INTO bookings (id, created_at, payload) VALUES (?, 'x', '{}')", args: [id] });
      await client.execute({
        sql: "INSERT INTO deals (booking_id, stage, reason, next_step, next_at, value, playbook, lever, updated_by, created_at, updated_at, monthly) VALUES (?, ?, 'why', 'next', '2026-12-20', ?, 'Roofing', 'conv', 'u1', 'c', 'u', 497)",
        args: [id, stage, value],
      });
    };
    await add('a', 'won', 4500.5);
    await add('b', 'lost');
    await expect(add('c', 'no_show')).rejects.toThrow(/CHECK/);
    const before = (await client.execute('SELECT * FROM deals ORDER BY booking_id')).rows.map((r) => ({ ...r }));

    await migrate(client, ORG_MIGRATIONS);
    expect((await client.execute('SELECT * FROM deals ORDER BY booking_id')).rows.map((r) => ({ ...r }))).toEqual(before);
    await add('d', 'no_show');
    await add('e', 'not_fit');
    // The rest of the table's rules still hold: one deal a call, and no amount below zero.
    await expect(client.execute("INSERT INTO deals (booking_id, stage, updated_by, created_at, updated_at) VALUES ('a', 'won', 'u', 'c', 'u')")).rejects.toThrow(/UNIQUE/);
    await expect(add('f', 'won', -1)).rejects.toThrow(/CHECK/);
  });

  it('refuses a list whose applied statements were edited or removed', async () => {
    const client = open(tempDir());
    await migrate(client, ['CREATE TABLE t (id TEXT)', 'CREATE TABLE u (id TEXT)']);

    await expect(migrate(client, ['CREATE TABLE t (id INTEGER)', 'CREATE TABLE u (id TEXT)'])).rejects.toThrow(/append-only/);
    await expect(migrate(client, ['CREATE TABLE t (id TEXT)'])).rejects.toThrow(/2 migrations applied/);
  });

  it('opens a database whose statement differs only in a comment line', async () => {
    const client = open(tempDir());
    const table = (note: string) => `CREATE TABLE t (\n    id TEXT,\n${note}    name TEXT\n  )`;
    await migrate(client, [table('    -- what the name is for\n')]);

    expect(await migrate(client, [table('')])).toBe(0);
    expect(await migrate(client, [table('    -- other words\n'), 'CREATE TABLE u (id TEXT)'])).toBe(1);
    await expect(migrate(client, [table('    x TEXT,\n'), 'CREATE TABLE u (id TEXT)'])).rejects.toThrow(/append-only/);
  });

  // Live databases already ran these. Add new statements at the end of the list; never edit or move one of these.
  it.each([
    ['control', CONTROL_MIGRATIONS, 27, '84524c8e5b4a51cc097e9f466e0114d80aceb7e149f7f6d836cc95fdb2a941ba'],
    ['org', ORG_MIGRATIONS, 79, '6101c6879b2c5cf3e7f797ddefc25a46f4c873b09f326b37da70998df4a822c8'],
  ])('keeps the %s statements live databases already ran', (_name, list, ran, hash) => {
    const applied = list.slice(0, ran).map(withoutComments);
    expect(createHash('sha256').update(JSON.stringify(applied)).digest('hex')).toBe(hash);
  });

  it('applies nothing when a statement fails', async () => {
    const client = open(tempDir());
    await expect(migrate(client, ['CREATE TABLE t (id TEXT)', 'NOT SQL'])).rejects.toThrow();
    const { rows } = await client.execute("SELECT name FROM sqlite_master WHERE name = 't'");
    expect(rows).toHaveLength(0);
    expect((await client.execute('SELECT count(*) AS n FROM schema_migrations')).rows[0]!.n).toBe(0);
  });

  it('adds bookings_secret to a control database that already has organisations', async () => {
    const client = open(tempDir());
    const before = CONTROL_MIGRATIONS.slice(0, 3);
    await migrate(client, before);
    await client.execute("INSERT INTO orgs (id, name, db_url, created_at) VALUES ('o1', 'Org', 'file:x.db', '2026-12-16')");

    expect(await migrate(client, CONTROL_MIGRATIONS)).toBe(CONTROL_MIGRATIONS.length - before.length);
    const { rows } = await client.execute('SELECT id, bookings_secret FROM orgs');
    expect(rows.map((r) => ({ ...r }))).toEqual([{ id: 'o1', bookings_secret: null }]);
  });

  it("makes each finished report its call's first saved run", async () => {
    const client = open(tempDir());
    await migrate(client, ORG_MIGRATIONS.slice(0, ORG_MIGRATIONS.findIndex((m) => m.startsWith('CREATE TABLE report_versions'))));
    const add = async (id: string, status: string, content: string | null) => {
      await client.execute({ sql: "INSERT INTO bookings (id, created_at, payload) VALUES (?, 'x', '{}')", args: [`b-${id}`] });
      await client.execute({ sql: "INSERT INTO reports (id, booking_id, status, content, created_at, updated_at) VALUES (?, ?, ?, ?, 'x', '2026-12-20')", args: [id, `b-${id}`, status, content] });
    };
    await add('found', 'ready', '{"facts":[{}]}');
    await add('empty', 'incomplete', '{"facts":[]}');
    await add('old-crash', 'incomplete', '{"notes":["x"]}');
    await add('running', 'researching', null);

    await migrate(client, ORG_MIGRATIONS);
    const { rows } = await client.execute('SELECT id, booking_id, status, content, made_at FROM report_versions');
    expect(rows.map((r) => ({ ...r }))).toEqual([{ id: 'found', booking_id: 'b-found', status: 'ready', content: '{"facts":[{}]}', made_at: '2026-12-20' }]);
    const reports = await client.execute('SELECT id, version_id FROM reports ORDER BY id');
    expect(reports.rows.map((r) => r.version_id)).toEqual([null, 'found', null, null]);
  });

  it('gives untouched playbook copies the new margin, and leaves one the org set', async () => {
    const client = open(tempDir());
    await migrate(client, ORG_MIGRATIONS.slice(0, ORG_MIGRATIONS.findIndex((m) => m.startsWith('UPDATE playbooks'))));
    const add = (id: string, template: string | null, margin: number, source: string | null, updated = '2026-12-20') =>
      client.execute({
        sql: "INSERT INTO playbooks (id, template_id, name, match, numbers, sources, created_at, updated_at) VALUES (?, ?, ?, '[]', ?, ?, '2026-12-20', ?)",
        args: [id, template, id, JSON.stringify({ leads: 10, conv: 0.5, tx: 1, sale: 100, margin }), JSON.stringify({ leads: null, margin: source }), updated],
      });
    await add('untouched', 'salon', 0.12, null);
    await add('other-number-edited', 'injury', 0.4, 'https://a.example', '2026-12-21');
    await add('margin-set', 'salon', 0.6, null, '2026-12-21');
    await add('own', null, 0.12, null);
    await add('gross-already', 'roofing', 0.3, 'https://b.example');
    await add('medspa', 'medspa', 0.6, 'https://c.example');
    await add('contractor', 'contractor', 0.063, 'https://d.example');
    await add('contractor-set', 'contractor', 0.35, null, '2026-12-21');

    await migrate(client, ORG_MIGRATIONS);
    const { rows } = await client.execute('SELECT id, numbers, sources FROM playbooks');
    const got: Record<string, { numbers: Record<string, number | null>; source: string | null }> = Object.fromEntries(rows.map((r) => [String(r.id), { numbers: JSON.parse(String(r.numbers)), source: JSON.parse(String(r.sources)).margin }]));
    expect(Object.fromEntries(Object.entries(got).map(([id, r]) => [id, r.numbers.margin]))).toEqual({
      untouched: null, 'other-number-edited': null, 'margin-set': 0.6, own: 0.12, 'gross-already': 0.3, medspa: 0.5, contractor: 0.3, 'contractor-set': 0.35,
    });
    expect(got.untouched!.numbers).toEqual({ leads: 10, conv: 0.5, tx: 1, sale: 100, margin: null });
    expect(got['other-number-edited']!.source).toBeNull();
    // What an untouched copy gets is what the library now holds.
    for (const id of ['medspa', 'contractor']) {
      const t = PLAYBOOK_TEMPLATES.find((p) => p.id === id)!;
      expect([got[id]!.numbers.margin, got[id]!.source]).toEqual([t.values.margin, t.sources.margin]);
    }
    const nulled = PLAYBOOK_TEMPLATES.filter((p) => p.values.margin === null).map((p) => p.id);
    for (const id of nulled) expect(ORG_MIGRATIONS.find((m) => m.startsWith('UPDATE playbooks')), id).toContain(`'${id}'`);
  });

  it('leaves bot calls, notes and minutes as they were when computer recordings arrive', async () => {
    const client = open(tempDir());
    await migrate(client, ORG_MIGRATIONS.slice(0, ORG_MIGRATIONS.findIndex((m) => m.startsWith('CREATE TABLE desktop_recordings'))));
    await client.execute("INSERT INTO bookings (id, created_at, payload) VALUES ('b', 'then', '{}')");
    await client.execute("INSERT INTO calls (id, booking_id, status, bot_id, created_at) VALUES ('c', 'b', 'scheduled', 'bot', 'then')");
    await client.execute("INSERT INTO call_notes (id, source, booking_id, bot_id, status, created_at, updated_at) VALUES ('c', 'booking', 'b', 'bot', 'ready', 'then', 'then')");
    await client.execute("INSERT INTO bot_sessions (bot_id, started_at, minutes) VALUES ('bot', 'then', 12.5)");
    const read = async () => Promise.all(['calls', 'call_notes', 'bot_sessions'].map(async (t) => (await client.execute(`SELECT * FROM ${t}`)).rows.map((r) => ({ ...r }))));
    const before = await read();
    await migrate(client, ORG_MIGRATIONS);
    // Columns added since are extra; every one there before keeps its value.
    expect(await read()).toMatchObject(before);
    expect((await client.execute('SELECT * FROM desktop_recordings')).rows).toEqual([]);
  });

  it('adds booking_key to an org database that already has bookings, and keeps keys unique', async () => {
    const client = open(tempDir());
    const before = ORG_MIGRATIONS.indexOf('ALTER TABLE bookings ADD COLUMN booking_key TEXT');
    await migrate(client, ORG_MIGRATIONS.slice(0, before));
    const row = (id: string, key?: string) =>
      client.execute({
        sql: `INSERT INTO bookings (id, created_at, payload${key ? ', booking_key' : ''}) VALUES (?, '2026-12-16', '{}'${key ? ', ?' : ''})`,
        args: key ? [id, key] : [id],
      });
    await row('old1');
    await row('old2');

    await migrate(client, ORG_MIGRATIONS);
    // Rows with no key, old or new, never clash.
    await row('new-null');
    await row('k1', 'id:fb-1');
    await expect(row('k2', 'id:fb-1')).rejects.toThrow(/UNIQUE/);
    const { rows } = await client.execute('SELECT id FROM bookings ORDER BY id');
    expect(rows.map((r) => r.id)).toEqual(['k1', 'new-null', 'old1', 'old2']);
  });
});
