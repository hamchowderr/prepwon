import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { mkdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';

import { type Client, createClient } from '@libsql/client';

import { migrate } from './migrate.ts';
import { CONTROL_MIGRATIONS, ORG_MIGRATIONS } from './schema.ts';

export type OrgRole = 'owner' | 'member';

export interface Org {
  id: string;
  name: string;
  website: string | null;
  dbUrl: string;
  createdAt: string;
}

export interface UserOrg extends Org {
  role: OrgRole;
}

/** Creates an organisation's own database and returns its URL. */
export type ProvisionOrgDb = (orgId: string) => Promise<string>;

export interface ControlOptions {
  /** The control database URL: `file:` in dev and tests, `libsql://` on Turso. */
  url: string;
  authToken?: string;
  /** Folder for organisation databases when they are local files. */
  dataDir?: string;
  /**
   * Creates an organisation's database. Defaults to a file under `dataDir`;
   * `tursoOrgDbProvisioner` makes a Turso database per organisation.
   */
  provisionOrgDb?: ProvisionOrgDb;
  /** Token for organisation databases that need one (a Turso group token). */
  orgAuthToken?: string;
}

/** One file per organisation under `dataDir`, made if missing. libSQL creates the file on first use. */
export function fileOrgDbProvisioner(dataDir: string): ProvisionOrgDb {
  const dir = resolve(dataDir);
  return async (orgId) => {
    await mkdir(dir, { recursive: true });
    return `file:${join(dir, `org-${orgId}.db`)}`;
  };
}

function defaultProvisioner(options: ControlOptions): ProvisionOrgDb {
  if (options.provisionOrgDb) return options.provisionOrgDb;
  if (options.dataDir) return fileOrgDbProvisioner(options.dataDir);
  return async () => {
    throw new Error('No way to create an organisation database: pass dataDir for files, or provisionOrgDb.');
  };
}

function toOrg(row: Record<string, unknown>): Org {
  return {
    id: String(row.id),
    name: String(row.name),
    website: row.website == null ? null : String(row.website),
    dbUrl: String(row.db_url),
    createdAt: String(row.created_at),
  };
}

const sha256 = (value: string) => createHash('sha256').update(value).digest();

const ORG_COLUMNS = 'orgs.id, orgs.name, orgs.website, orgs.db_url, orgs.created_at';

export interface ControlDb {
  /** The control database client, also Better Auth's database (see `authDatabase`). */
  client: Client;
  /** Applies the control migrations. Safe to run again. */
  migrate(): Promise<number>;
  /** Creates an organisation and its own migrated database. */
  createOrg(input: { name: string; website?: string | null }): Promise<Org>;
  getOrg(orgId: string): Promise<Org | null>;
  listOrgs(): Promise<Org[]>;
  /** The organisation's database client, opened once and cached. */
  openOrgDb(orgId: string): Promise<Client>;
  /** Adds a user to an organisation, or changes their role. */
  addMember(orgId: string, userId: string, role: OrgRole): Promise<void>;
  orgsForUser(userId: string): Promise<UserOrg[]>;
  /**
   * Makes a new bookings webhook secret for an organisation, replacing any
   * earlier one, and returns it. Only its SHA-256 is stored, so it is shown once.
   */
  setBookingsSecret(orgId: string): Promise<string>;
  /** Whether `given` is the organisation's bookings secret, compared in constant time. False when none is set. */
  checkBookingsSecret(orgId: string, given: string): Promise<boolean>;
  /** Closes the control client and every cached organisation client. */
  close(): void;
}

/**
 * How long a local `file:` database waits for another connection's lock before
 * failing with SQLITE_BUSY. The web app, the API server and test workers open
 * the same files; libSQL fails at once by default. Remote Turso URLs ignore it.
 */
export const BUSY_TIMEOUT_MS = 5000;

export function openControlDb(options: ControlOptions): ControlDb {
  const client = createClient({ url: options.url, authToken: options.authToken, timeout: BUSY_TIMEOUT_MS });
  const provision = defaultProvisioner(options);
  const orgClients = new Map<string, Client>();
  // Each org database is brought up to the current schema once per process, on first open.
  const migrated = new Map<string, Promise<Client>>();

  async function getOrg(orgId: string): Promise<Org | null> {
    const { rows } = await client.execute({ sql: `SELECT ${ORG_COLUMNS} FROM orgs WHERE id = ?`, args: [orgId] });
    return rows[0] ? toOrg(rows[0]) : null;
  }

  function orgClient(org: Org): Client {
    let db = orgClients.get(org.id);
    if (!db) {
      db = createClient({ url: org.dbUrl, authToken: options.orgAuthToken, timeout: BUSY_TIMEOUT_MS });
      orgClients.set(org.id, db);
    }
    return db;
  }

  return {
    client,
    migrate: () => migrate(client, CONTROL_MIGRATIONS),

    async createOrg({ name, website }) {
      const id = randomUUID();
      const org: Org = { id, name, website: website ?? null, dbUrl: await provision(id), createdAt: new Date().toISOString() };
      await migrate(orgClient(org), ORG_MIGRATIONS);
      await client.execute({
        sql: 'INSERT INTO orgs (id, name, website, db_url, created_at) VALUES (?, ?, ?, ?, ?)',
        args: [org.id, org.name, org.website, org.dbUrl, org.createdAt],
      });
      return org;
    },

    getOrg,

    async listOrgs() {
      const { rows } = await client.execute(`SELECT ${ORG_COLUMNS} FROM orgs ORDER BY created_at, id`);
      return rows.map(toOrg);
    },

    /**
     * The organisation's database, migrated to the current schema the first time
     * this process opens it, so companies made before a release get its migrations.
     */
    openOrgDb(orgId) {
      let opening = migrated.get(orgId);
      if (!opening) {
        opening = (async () => {
          const org = await getOrg(orgId);
          if (!org) throw new Error(`No organisation ${orgId}.`);
          const db = orgClient(org);
          await migrate(db, ORG_MIGRATIONS);
          return db;
        })();
        migrated.set(orgId, opening);
        // A failed open is tried again next time.
        opening.catch(() => migrated.delete(orgId));
      }
      return opening;
    },

    async addMember(orgId, userId, role) {
      await client.execute({
        sql: `INSERT INTO org_members (org_id, user_id, role, created_at) VALUES (?, ?, ?, ?)
              ON CONFLICT (org_id, user_id) DO UPDATE SET role = excluded.role`,
        args: [orgId, userId, role, new Date().toISOString()],
      });
    },

    async orgsForUser(userId) {
      const { rows } = await client.execute({
        sql: `SELECT ${ORG_COLUMNS}, org_members.role FROM org_members
              JOIN orgs ON orgs.id = org_members.org_id
              WHERE org_members.user_id = ? ORDER BY orgs.created_at, orgs.id`,
        args: [userId],
      });
      return rows.map((row) => ({ ...toOrg(row), role: row.role as OrgRole }));
    },

    async setBookingsSecret(orgId) {
      const secret = randomBytes(32).toString('base64url');
      const { rowsAffected } = await client.execute({
        sql: 'UPDATE orgs SET bookings_secret = ? WHERE id = ?',
        args: [sha256(secret).toString('hex'), orgId],
      });
      if (rowsAffected !== 1) throw new Error(`No organisation ${orgId}.`);
      return secret;
    },

    async checkBookingsSecret(orgId, given) {
      const { rows } = await client.execute({ sql: 'SELECT bookings_secret FROM orgs WHERE id = ?', args: [orgId] });
      const stored = rows[0]?.bookings_secret;
      if (typeof stored !== 'string' || !given) return false;
      // Both sides are 32-byte digests, so the comparison takes the same time whatever was given.
      return timingSafeEqual(new Uint8Array(Buffer.from(stored, 'hex')), new Uint8Array(sha256(given)));
    },

    close() {
      for (const db of orgClients.values()) db.close();
      orgClients.clear();
      migrated.clear();
      client.close();
    },
  };
}
