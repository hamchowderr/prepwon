import type { Client } from '@libsql/client';
import { OPENING, OPENING_KEYS, type OwnOpening } from '@prepwon/domain';
import { z } from 'zod';

const line = z.string().trim().max(300, 'Keep each line under 300 characters');

export const openingInput = z.strictObject({ lines: z.strictObject({ purpose: line, pen: line, booked: line }) });

/** What the org's reps say first on a call, in its own database. One row per org. */
export function openingStore(db: Client, now: () => Date = () => new Date()) {
  return {
    async get(): Promise<OwnOpening> {
      const r = (await db.execute('SELECT lines FROM call_opening WHERE id = 1')).rows[0];
      return r ? (JSON.parse(String(r.lines)) as OwnOpening) : {};
    },
    /** An empty line, or one left as it is, goes back to the standard line. */
    async save(typed: OwnOpening): Promise<OwnOpening> {
      const lines: OwnOpening = Object.fromEntries(OPENING_KEYS.flatMap((k) => (typed[k] && typed[k] !== OPENING[k].line ? [[k, typed[k]]] : [])));
      await db.execute({
        sql: 'INSERT INTO call_opening (id, lines, updated_at) VALUES (1, ?, ?) ON CONFLICT (id) DO UPDATE SET lines = excluded.lines, updated_at = excluded.updated_at',
        args: [JSON.stringify(lines), now().toISOString()],
      });
      return lines;
    },
  };
}
