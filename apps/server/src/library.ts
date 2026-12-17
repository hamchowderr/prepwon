import { randomUUID } from 'node:crypto';

import type { Client } from '@libsql/client';
import { LEVERS, type Lever, matchPlaybook, PLAYBOOK_TEMPLATES, SERVICE_TEMPLATES, type Values } from '@prepwon/domain';
import { z } from 'zod';

import type { FindPlaybook, Playbook } from './report/build.ts';

/** One of the org's playbooks, as stored in its database. */
export interface OrgPlaybook {
  id: string;
  templateId: string | null;
  name: string;
  match: string[];
  numbers: Values;
  sources: Record<Lever, string | null>;
}

/** One service the org sells, with its own price (null until set). */
export interface OrgService {
  id: string;
  templateId: string | null;
  name: string;
  lever: Lever;
  does: string;
  price: number | null;
}

const share = z.number().gt(0).max(1);
const numbers = z.object({ leads: z.number().positive(), conv: share, tx: z.number().positive(), sale: z.number().positive(), margin: share });
const sources = z.object(Object.fromEntries(LEVERS.map((l) => [l, z.url().nullable()])) as Record<Lever, z.ZodNullable<z.ZodURL>>);
const text = (max: number) => z.string().trim().min(1).max(max);

/** A new playbook: from a template (`templateId` only) or the org's own (every field). */
export const playbookInput = z.union([
  z.strictObject({ templateId: z.enum(PLAYBOOK_TEMPLATES.map((t) => t.id) as [string, ...string[]]) }),
  z.strictObject({ name: text(100), match: z.array(text(60)).max(20), numbers, sources: sources.partial().optional() }),
]);

/** Changes to a playbook: its name, match words or numbers. */
export const playbookPatch = z.strictObject({ name: text(100).optional(), match: z.array(text(60)).max(20).optional(), numbers: numbers.partial().optional() });

/** A new service: from a template, or the org's own; the price is optional. */
export const serviceInput = z.union([
  z.strictObject({ templateId: z.enum(SERVICE_TEMPLATES.map((t) => t.id) as [string, ...string[]]), price: z.number().min(0).nullable().optional() }),
  z.strictObject({ name: text(100), lever: z.enum(LEVERS), does: text(300), price: z.number().min(0).nullable().optional() }),
]);

export const servicePatch = z.strictObject({ name: text(100).optional(), does: text(300).optional(), price: z.number().min(0).nullable().optional() });

const json = <T>(v: unknown) => JSON.parse(String(v)) as T;
const toPlaybook = (r: Record<string, unknown>): OrgPlaybook => ({
  id: String(r.id),
  templateId: r.template_id == null ? null : String(r.template_id),
  name: String(r.name),
  match: json(r.match),
  numbers: json(r.numbers),
  sources: json(r.sources),
});
const toService = (r: Record<string, unknown>): OrgService => ({
  id: String(r.id),
  templateId: r.template_id == null ? null : String(r.template_id),
  name: String(r.name),
  lever: r.lever as Lever,
  does: String(r.does),
  price: r.price == null ? null : Number(r.price),
});

const fromTemplate = (t: (typeof PLAYBOOK_TEMPLATES)[number]): OrgPlaybook => ({
  id: randomUUID(),
  templateId: t.id,
  name: t.name,
  match: t.match,
  numbers: t.values,
  sources: t.sources,
});

const noSources = () => Object.fromEntries(LEVERS.map((l) => [l, null])) as Record<Lever, string | null>;

/** Reads and writes an org's playbooks and services in its own database. */
export function orgLibrary(db: Client, now: () => Date = () => new Date()) {
  return {
    async playbooks(): Promise<OrgPlaybook[]> {
      return (await db.execute('SELECT * FROM playbooks ORDER BY name, id')).rows.map(toPlaybook);
    },

    async addPlaybook(input: z.infer<typeof playbookInput>): Promise<OrgPlaybook> {
      const p: OrgPlaybook =
        'templateId' in input
          ? fromTemplate(PLAYBOOK_TEMPLATES.find((t) => t.id === input.templateId)!)
          : { id: randomUUID(), templateId: null, name: input.name, match: input.match, numbers: input.numbers, sources: { ...noSources(), ...input.sources } };
      const at = now().toISOString();
      await db.execute({
        sql: 'INSERT INTO playbooks (id, template_id, name, match, numbers, sources, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        args: [p.id, p.templateId, p.name, JSON.stringify(p.match), JSON.stringify(p.numbers), JSON.stringify(p.sources), at, at],
      });
      return p;
    },

    /** A number the org changes stops citing the template's source, because the number is now the org's. */
    async updatePlaybook(id: string, patch: z.infer<typeof playbookPatch>): Promise<OrgPlaybook | null> {
      const { rows } = await db.execute({ sql: 'SELECT * FROM playbooks WHERE id = ?', args: [id] });
      if (!rows[0]) return null;
      const p = toPlaybook(rows[0]);
      const changed = Object.keys(patch.numbers ?? {}) as Lever[];
      const next: OrgPlaybook = {
        ...p,
        name: patch.name ?? p.name,
        match: patch.match ?? p.match,
        numbers: { ...p.numbers, ...patch.numbers },
        sources: { ...p.sources, ...Object.fromEntries(changed.map((l) => [l, null])) },
      };
      await db.execute({
        sql: 'UPDATE playbooks SET name = ?, match = ?, numbers = ?, sources = ?, updated_at = ? WHERE id = ?',
        args: [next.name, JSON.stringify(next.match), JSON.stringify(next.numbers), JSON.stringify(next.sources), now().toISOString(), id],
      });
      return next;
    },

    async removePlaybook(id: string): Promise<boolean> {
      return (await db.execute({ sql: 'DELETE FROM playbooks WHERE id = ?', args: [id] })).rowsAffected === 1;
    },

    async services(): Promise<OrgService[]> {
      return (await db.execute('SELECT * FROM services ORDER BY name, id')).rows.map(toService);
    },

    async addService(input: z.infer<typeof serviceInput>): Promise<OrgService> {
      const t = 'templateId' in input ? SERVICE_TEMPLATES.find((x) => x.id === input.templateId)! : null;
      const s: OrgService =
        t || 'templateId' in input
          ? { id: randomUUID(), templateId: t!.id, name: t!.name, lever: t!.lever, does: t!.does, price: input.price ?? null }
          : { id: randomUUID(), templateId: null, name: input.name, lever: input.lever, does: input.does, price: input.price ?? null };
      const at = now().toISOString();
      await db.execute({
        sql: 'INSERT INTO services (id, template_id, name, lever, does, price, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        args: [s.id, s.templateId, s.name, s.lever, s.does, s.price, at, at],
      });
      return s;
    },

    async updateService(id: string, patch: z.infer<typeof servicePatch>): Promise<OrgService | null> {
      const { rows } = await db.execute({ sql: 'SELECT * FROM services WHERE id = ?', args: [id] });
      if (!rows[0]) return null;
      const s = toService(rows[0]);
      const next = { ...s, name: patch.name ?? s.name, does: patch.does ?? s.does, price: patch.price === undefined ? s.price : patch.price };
      await db.execute({
        sql: 'UPDATE services SET name = ?, does = ?, price = ?, updated_at = ? WHERE id = ?',
        args: [next.name, next.does, next.price, now().toISOString(), id],
      });
      return next;
    },

    async removeService(id: string): Promise<boolean> {
      return (await db.execute({ sql: 'DELETE FROM services WHERE id = ?', args: [id] })).rowsAffected === 1;
    },
  };
}

/** The org's playbook for a researched industry, and the services it sells, for the report. */
export function libraryFinder(openOrgDb: (orgId: string) => Promise<Client>): FindPlaybook {
  return async (orgId, industry) => {
    const lib = orgLibrary(await openOrgDb(orgId));
    const p = matchPlaybook(industry, await lib.playbooks());
    const services = (await lib.services()).map(({ id, name, lever, price }) => ({ id, name, lever, price }));
    const playbook: Playbook | null = p
      ? {
          name: p.name,
          values: p.numbers,
          source: LEVERS.every((l) => p.sources[l]) ? 'Published figures' : 'Usual figures, some estimated',
        }
      : null;
    return { playbook, services };
  };
}
