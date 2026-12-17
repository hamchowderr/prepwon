import type { Client } from '@libsql/client';
import { LEVERS } from '@prepwon/domain';
import { z } from 'zod';

import { orgLibrary } from '../library.ts';
import type { CompanyDraft, DraftService } from './profile.ts';

export interface CompanyProfile {
  website: string;
  draft: CompanyDraft | null;
  approved: CompanyDraft | null;
  draftedAt: string | null;
  approvedAt: string | null;
  approvedBy: string | null;
}

const text = (max: number) => z.string().trim().min(1).max(max);

/** A person's edit of the draft: the whole summary, audience and service list. */
export const companyEdit = z.strictObject({
  summary: text(600),
  audience: text(300),
  services: z
    .array(z.strictObject({ name: text(100), does: text(300), lever: z.enum(LEVERS), source: z.url().nullable().optional() }))
    .max(30),
});

const json = <T>(v: unknown) => (v == null ? null : (JSON.parse(String(v)) as T));

/** The org's company profile, in its own database. One row per org. */
export function companyStore(db: Client, now: () => Date = () => new Date()) {
  async function get(): Promise<CompanyProfile | null> {
    const r = (await db.execute('SELECT * FROM company_profile WHERE id = 1')).rows[0];
    if (!r) return null;
    return {
      website: String(r.website),
      draft: json(r.draft),
      approved: json(r.approved),
      draftedAt: r.drafted_at == null ? null : String(r.drafted_at),
      approvedAt: r.approved_at == null ? null : String(r.approved_at),
      approvedBy: r.approved_by == null ? null : String(r.approved_by),
    };
  }

  return {
    get,

    /** What reports and agents may use: the approved profile only, never a draft. */
    async approved(): Promise<CompanyDraft | null> {
      return (await get())?.approved ?? null;
    },

    /** A new draft replaces the old draft. The approved profile stays as it was. */
    async saveDraft(draft: CompanyDraft): Promise<CompanyProfile> {
      await db.execute({
        sql: `INSERT INTO company_profile (id, website, draft, drafted_at) VALUES (1, ?, ?, ?)
              ON CONFLICT (id) DO UPDATE SET website = excluded.website, draft = excluded.draft, drafted_at = excluded.drafted_at`,
        args: [draft.website, JSON.stringify(draft), now().toISOString()],
      });
      return (await get())!;
    },

    /** Replaces the draft's text and services. A service a person wrote cites no page. */
    async editDraft(edit: z.infer<typeof companyEdit>): Promise<CompanyProfile | null> {
      const current = await get();
      if (!current?.draft) return null;
      const before = new Map(current.draft.services.map((s) => [s.name.toLowerCase(), s]));
      const services: DraftService[] = edit.services.map((s) => {
        const old = before.get(s.name.toLowerCase());
        const unchanged = old && old.does === s.does && old.lever === s.lever;
        return { name: s.name, does: s.does, lever: s.lever, source: unchanged ? old.source : null };
      });
      const draft: CompanyDraft = { ...current.draft, summary: edit.summary, audience: edit.audience, services };
      await db.execute({ sql: 'UPDATE company_profile SET draft = ? WHERE id = 1', args: [JSON.stringify(draft)] });
      return (await get())!;
    },

    /**
     * Approves the draft as it stands, and adds each of its services the org
     * does not sell yet (by name) to the org's services, with no price.
     */
    async approve(userId: string): Promise<CompanyProfile | null> {
      const current = await get();
      if (!current?.draft) return null;
      const lib = orgLibrary(db, now);
      const have = new Set((await lib.services()).map((s) => s.name.toLowerCase()));
      for (const s of current.draft.services) {
        if (have.has(s.name.toLowerCase())) continue;
        have.add(s.name.toLowerCase());
        await lib.addService({ name: s.name, lever: s.lever, does: s.does, price: null });
      }
      await db.execute({
        sql: 'UPDATE company_profile SET approved = draft, approved_at = ?, approved_by = ? WHERE id = 1',
        args: [now().toISOString(), userId],
      });
      return (await get())!;
    },
  };
}
