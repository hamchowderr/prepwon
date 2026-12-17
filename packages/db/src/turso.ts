import { createClient as createTursoClient } from '@tursodatabase/api';

import type { ControlOptions, ProvisionOrgDb } from './control.ts';

/** The part of the Turso Platform API client this package uses. */
export interface TursoDatabases {
  create(name: string, options: { group: string }): Promise<{ hostname: string }>;
  get(name: string): Promise<{ hostname: string }>;
}

export interface TursoOptions {
  /** Turso organisation slug. */
  org: string;
  /** Platform API token: creates databases. Never used to open one. */
  apiToken: string;
  /** The group new databases join; its token opens every database in it. */
  group: string;
  /** Overrides the API client, for tests. */
  databases?: TursoDatabases;
}

/** One database per organisation: `prepwon-org-<id>`, lower case, within Turso's 64-character limit. */
export function tursoDbName(orgId: string): string {
  const name = `prepwon-org-${orgId.toLowerCase().replace(/[^a-z0-9-]/g, '-')}`;
  if (name.length > 64) throw new Error(`Organisation id too long for a Turso database name: ${orgId}`);
  return name;
}

/**
 * Creates the organisation's database in the group through the Turso Platform
 * API and returns its libsql:// URL. A database left by an earlier attempt that
 * failed after creating it (409) is reused, so retrying sign-up does not fail.
 */
export function tursoOrgDbProvisioner(options: TursoOptions): ProvisionOrgDb {
  const databases = options.databases ?? createTursoClient({ org: options.org, token: options.apiToken }).databases;
  return async (orgId) => {
    const name = tursoDbName(orgId);
    try {
      const db = await databases.create(name, { group: options.group });
      return `libsql://${db.hostname}`;
    } catch (error) {
      if ((error as { status?: number }).status !== 409) throw error;
      return `libsql://${(await databases.get(name)).hostname}`;
    }
  };
}

type Env = Record<string, string | undefined>;

/**
 * Where organisation databases live, from the environment. `PREPWON_ORG_DB=turso`
 * makes one Turso database per organisation (needs TURSO_ORG, TURSO_API_TOKEN and
 * TURSO_GROUP_TOKEN; TURSO_GROUP defaults to `default`). Anything else keeps
 * files under PREPWON_DATA_DIR.
 */
export function orgDbOptionsFromEnv(env: Env): Pick<ControlOptions, 'dataDir' | 'provisionOrgDb' | 'orgAuthToken'> {
  if (env.PREPWON_ORG_DB !== 'turso') return { dataDir: env.PREPWON_DATA_DIR || './data/orgs' };
  const missing = ['TURSO_ORG', 'TURSO_API_TOKEN', 'TURSO_GROUP_TOKEN'].filter((k) => !env[k]?.trim());
  if (missing.length) throw new Error(`PREPWON_ORG_DB=turso needs ${missing.join(', ')}.`);
  return {
    provisionOrgDb: tursoOrgDbProvisioner({ org: env.TURSO_ORG!.trim(), apiToken: env.TURSO_API_TOKEN!.trim(), group: env.TURSO_GROUP?.trim() || 'default' }),
    orgAuthToken: env.TURSO_GROUP_TOKEN!.trim(),
  };
}
