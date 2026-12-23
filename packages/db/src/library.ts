/**
 * An organisation's own playbooks and services, in its database: the API's
 * library routes and the web app's Playbooks page both read and write here.
 */
import { randomUUID } from 'node:crypto';

import type { Client } from '@libsql/client';
import { type FixStage, LEVERS, type Lever, type NumberKey, PLAYBOOK_TEMPLATES, type PlaybookValues, type PlaybookVariant, SERVICE_TEMPLATES } from '@prepwon/domain';
import { z } from 'zod';

/** One of the org's playbooks, as stored in its database. */
export interface OrgPlaybook {
  id: string;
  templateId: string | null;
  name: string;
  match: string[];
  numbers: PlaybookValues;
  sources: Record<Lever, string | null> & { stay?: string | null };
  /** The businesses its industry covers; empty for the org's own playbooks and copies made before variants. */
  variants: PlaybookVariant[];
}

/** One service the org sells, with its own prices (null until set). */
export interface OrgService {
  id: string;
  templateId: string | null;
  name: string;
  lever: Lever;
  /** 'stay' when it keeps existing customers; comes from its template. */
  stage: FixStage | null;
  does: string;
  /** Paid once. */
  price: number | null;
  /** Paid every month. */
  monthly: number | null;
}

const share = z.number().gt(0).max(1);
const numbers = z.object({ leads: z.number().positive(), conv: share, tx: z.number().positive(), sale: z.number().positive(), margin: share.nullable(), existing: z.number().min(0).optional(), stay: z.number().min(0).max(1).optional() });
const sources = z.object(Object.fromEntries(LEVERS.map((l) => [l, z.url().nullable()])) as Record<Lever, z.ZodNullable<z.ZodURL>>);
const text = (max: number) => z.string().trim().min(1).max(max);

/** A new playbook: from a template (`templateId` only) or the org's own (every field). */
export const playbookInput = z.union([
  z.strictObject({ templateId: z.enum(PLAYBOOK_TEMPLATES.map((t) => t.id) as [string, ...string[]]) }),
  z.strictObject({ name: text(100), match: z.array(text(60)).max(20), numbers, sources: sources.partial().optional() }),
]);

/** Changes to a playbook: its name, match words or numbers. */
export const playbookPatch = z.strictObject({ name: text(100).optional(), match: z.array(text(60)).max(20).optional(), numbers: numbers.partial().optional() });

const amount = z.number().min(0).nullable().optional();

/** A new service: from a template, or the org's own; both prices are optional. */
export const serviceInput = z.union([
  z.strictObject({ templateId: z.enum(SERVICE_TEMPLATES.map((t) => t.id) as [string, ...string[]]), price: amount, monthly: amount }),
  z.strictObject({ name: text(100), lever: z.enum(LEVERS), does: text(300), price: amount, monthly: amount }),
]);

export const servicePatch = z.strictObject({ name: text(100).optional(), does: text(300).optional(), price: amount, monthly: amount });

const json = <T>(v: unknown) => JSON.parse(String(v)) as T;
const toPlaybook = (r: Record<string, unknown>): OrgPlaybook => ({
  id: String(r.id),
  templateId: r.template_id == null ? null : String(r.template_id),
  name: String(r.name),
  match: json(r.match),
  numbers: json(r.numbers),
  sources: json(r.sources),
  variants: r.variants == null ? [] : json(r.variants),
});
const stageOf = (templateId: unknown) => SERVICE_TEMPLATES.find((t) => t.id === templateId)?.stage ?? null;
const toService = (r: Record<string, unknown>): OrgService => ({
  id: String(r.id),
  templateId: r.template_id == null ? null : String(r.template_id),
  name: String(r.name),
  lever: r.lever as Lever,
  stage: stageOf(r.template_id),
  does: String(r.does),
  price: r.price == null ? null : Number(r.price),
  monthly: r.monthly == null ? null : Number(r.monthly),
});

const fromTemplate = (t: (typeof PLAYBOOK_TEMPLATES)[number]): OrgPlaybook => ({
  id: randomUUID(),
  templateId: t.id,
  name: t.name,
  match: t.match,
  numbers: t.values,
  sources: t.sources,
  variants: t.variants ?? [],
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
          : { id: randomUUID(), templateId: null, name: input.name, match: input.match, numbers: input.numbers, sources: { ...noSources(), ...input.sources }, variants: [] };
      const at = now().toISOString();
      await db.execute({
        sql: 'INSERT INTO playbooks (id, template_id, name, match, numbers, sources, variants, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
        args: [p.id, p.templateId, p.name, JSON.stringify(p.match), JSON.stringify(p.numbers), JSON.stringify(p.sources), p.variants.length ? JSON.stringify(p.variants) : null, at, at],
      });
      return p;
    },

    /** A number the org changes stops citing the template's source, because the number is now the org's. */
    async updatePlaybook(id: string, patch: z.infer<typeof playbookPatch>): Promise<OrgPlaybook | null> {
      const { rows } = await db.execute({ sql: 'SELECT * FROM playbooks WHERE id = ?', args: [id] });
      if (!rows[0]) return null;
      const p = toPlaybook(rows[0]);
      const changed = Object.keys(patch.numbers ?? {}) as NumberKey[];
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
          ? { id: randomUUID(), templateId: t!.id, name: t!.name, lever: t!.lever, stage: stageOf(t!.id), does: t!.does, price: input.price ?? null, monthly: input.monthly ?? null }
          : { id: randomUUID(), templateId: null, name: input.name, lever: input.lever, stage: null, does: input.does, price: input.price ?? null, monthly: input.monthly ?? null };
      const at = now().toISOString();
      await db.execute({
        sql: 'INSERT INTO services (id, template_id, name, lever, does, price, monthly, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
        args: [s.id, s.templateId, s.name, s.lever, s.does, s.price, s.monthly, at, at],
      });
      return s;
    },

    async updateService(id: string, patch: z.infer<typeof servicePatch>): Promise<OrgService | null> {
      const { rows } = await db.execute({ sql: 'SELECT * FROM services WHERE id = ?', args: [id] });
      if (!rows[0]) return null;
      const s = toService(rows[0]);
      const next = { ...s, name: patch.name ?? s.name, does: patch.does ?? s.does, price: patch.price === undefined ? s.price : patch.price, monthly: patch.monthly === undefined ? s.monthly : patch.monthly };
      await db.execute({
        sql: 'UPDATE services SET name = ?, does = ?, price = ?, monthly = ?, updated_at = ? WHERE id = ?',
        args: [next.name, next.does, next.price, next.monthly, now().toISOString(), id],
      });
      return next;
    },

    async removeService(id: string): Promise<boolean> {
      return (await db.execute({ sql: 'DELETE FROM services WHERE id = ?', args: [id] })).rowsAffected === 1;
    },
  };
}
