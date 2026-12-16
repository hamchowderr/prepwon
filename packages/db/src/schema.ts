/**
 * Append-only migration lists, run with `migrate`. Add a statement at the end;
 * never edit or remove one that has shipped. Keep every change additive
 * (new tables, nullable columns, columns with defaults, non-unique indexes),
 * because a deploy migrates while the previous version still serves traffic.
 */

/** The control database: organisations and who belongs to them. Better Auth's tables live here too, migrated by `migrateAuth`. */
export const CONTROL_MIGRATIONS: readonly string[] = [
  `CREATE TABLE orgs (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    website TEXT,
    db_url TEXT NOT NULL,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE org_members (
    org_id TEXT NOT NULL REFERENCES orgs(id),
    user_id TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('owner', 'member')),
    created_at TEXT NOT NULL,
    PRIMARY KEY (org_id, user_id)
  )`,
  'CREATE INDEX org_members_user ON org_members (user_id)',
  // The SHA-256 (hex) of the organisation's bookings webhook secret; null until one is set.
  'ALTER TABLE orgs ADD COLUMN bookings_secret TEXT',
];

/** Each organisation's own database. */
export const ORG_MIGRATIONS: readonly string[] = [
  `CREATE TABLE bookings (
    id TEXT PRIMARY KEY,
    created_at TEXT NOT NULL,
    payload TEXT NOT NULL CHECK (json_valid(payload)),
    prospect_email TEXT,
    prospect_website TEXT,
    meeting_url TEXT,
    starts_at TEXT
  )`,
  'CREATE INDEX bookings_starts_at ON bookings (starts_at)',
];
