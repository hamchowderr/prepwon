import type { Client } from '@libsql/client';
import { KEEP_KEYS, type KeepAnswers } from '@prepwon/domain';
import { z } from 'zod';

const answer = z.string().trim().max(600, 'Keep each answer under 600 characters');

export const keepsInput = z.strictObject({ answers: z.strictObject({ accounts: answer, data: answer, cancel: answer, cover: answer }) });

/** What the org tells every client about accounts, data, cancelling and cover, in its own database. One row per org. */
export function keepsStore(db: Client, now: () => Date = () => new Date()) {
  return {
    async get(): Promise<KeepAnswers> {
      const r = (await db.execute('SELECT answers FROM client_keeps WHERE id = 1')).rows[0];
      return r ? (JSON.parse(String(r.answers)) as KeepAnswers) : {};
    },
    /** An empty answer is no answer. */
    async save(typed: KeepAnswers): Promise<KeepAnswers> {
      const answers: KeepAnswers = Object.fromEntries(KEEP_KEYS.flatMap((k) => (typed[k] ? [[k, typed[k]]] : [])));
      await db.execute({
        sql: 'INSERT INTO client_keeps (id, answers, updated_at) VALUES (1, ?, ?) ON CONFLICT (id) DO UPDATE SET answers = excluded.answers, updated_at = excluded.updated_at',
        args: [JSON.stringify(answers), now().toISOString()],
      });
      return answers;
    },
  };
}
