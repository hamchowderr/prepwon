import type { Client } from '@libsql/client';
import { LibsqlDialect } from 'kysely-libsql';

/**
 * Better Auth's `database` option for a libSQL client: the kysely-libsql
 * dialect on the caller's client. Better Auth cannot tell a third-party
 * dialect's SQL flavour, so `type` says it is SQLite.
 */
export function authDatabase(client: Client) {
  return { dialect: new LibsqlDialect({ client }), type: 'sqlite' as const };
}
