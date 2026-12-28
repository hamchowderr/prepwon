import type { Client } from '@libsql/client';

/** A statement without the lines that are only a comment. */
export function withoutComments(sql: string): string {
  return sql.replace(/^[ \t]*--.*\n?/gm, '');
}

/**
 * Applies an append-only list of SQL statements. Each applied statement is
 * recorded in `schema_migrations` by its position, so a second run applies
 * nothing. A list is changed only by appending: if a statement already applied
 * no longer matches the list, `migrate` refuses instead of guessing. Lines that
 * are only a comment don't count, since they change nothing in the database.
 *
 * Returns the number of statements applied by this run.
 */
export async function migrate(client: Client, statements: readonly string[]): Promise<number> {
  await client.execute(
    'CREATE TABLE IF NOT EXISTS schema_migrations (id INTEGER PRIMARY KEY, sql TEXT NOT NULL, applied_at TEXT NOT NULL)',
  );
  const tx = await client.transaction('write');
  try {
    const { rows } = await tx.execute('SELECT id, sql FROM schema_migrations ORDER BY id');
    if (rows.length > statements.length) {
      throw new Error(`The database has ${rows.length} migrations applied but the list has ${statements.length}.`);
    }
    rows.forEach((row, index) => {
      if (Number(row.id) !== index || withoutComments(String(row.sql)) !== withoutComments(statements[index]!)) {
        throw new Error(`Migration ${index} differs from the one applied. Migrations are append-only.`);
      }
    });
    const pending = statements.slice(rows.length);
    const appliedAt = new Date().toISOString();
    for (const [offset, sql] of pending.entries()) {
      await tx.execute(sql);
      await tx.execute({
        sql: 'INSERT INTO schema_migrations (id, sql, applied_at) VALUES (?, ?, ?)',
        args: [rows.length + offset, sql, appliedAt],
      });
    }
    await tx.commit();
    return pending.length;
  } finally {
    tx.close();
  }
}
