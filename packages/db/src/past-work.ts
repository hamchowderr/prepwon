import type { Client } from '@libsql/client';
import { type PastWork, PLAYBOOK_TEMPLATES } from '@prepwon/domain';
import { z } from 'zod';

const text = (what: string, max: number) => z.string().trim().min(1, `Fill in ${what}`).max(max, `Keep ${what} under ${max} characters`);

export const pastWorkInput = z.strictObject({
  work: z
    .array(
      z.strictObject({
        playbook: z.string().refine((id) => PLAYBOOK_TEMPLATES.some((p) => p.id === id), 'Pick an industry'),
        business: text('the business', 80),
        did: text('what you automated', 240),
        result: text('the result', 160),
        url: z
          .string()
          .trim()
          .max(500)
          .refine((u) => URL.canParse(u) && u.startsWith('https://'), 'The link must start with https://')
          .nullable(),
        from: z.string().max(200).optional(),
      }),
    )
    .max(50, 'Keep up to 50 examples'),
});

/** The org's own finished work, newest first, in its own database. */
export function pastWorkStore(db: Client, now: () => Date = () => new Date()) {
  return {
    async list(): Promise<PastWork[]> {
      const r = (await db.execute('SELECT work FROM past_work WHERE id = 1')).rows[0];
      const work = r ? (JSON.parse(String(r.work)) as PastWork[]) : [];
      if (!work.some((w) => w.from)) return work;
      // A client's result stays only while their permission stands, whatever was saved here since.
      const agreed = new Set((await db.execute('SELECT booking_id FROM deal_results WHERE agreed_on IS NOT NULL')).rows.map((d) => String(d.booking_id)));
      return work.filter((w) => !w.from || agreed.has(w.from));
    },
    async save(work: PastWork[]): Promise<PastWork[]> {
      await db.execute({
        sql: 'INSERT INTO past_work (id, work, updated_at) VALUES (1, ?, ?) ON CONFLICT (id) DO UPDATE SET work = excluded.work, updated_at = excluded.updated_at',
        args: [JSON.stringify(work), now().toISOString()],
      });
      return work;
    },
  };
}
