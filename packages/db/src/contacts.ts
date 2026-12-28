/** One member's contacts, in their company's database. Every read and write is for that member only. */
import { randomUUID } from 'node:crypto';

import type { Client } from '@libsql/client';
import { type AboutWork, type Closeness, type Contact, type DraftKind, draftFor, type FoundContact, mergeContacts, NO_ABOUT } from '@prepwon/domain';
import { z } from 'zod';

/** The most people one member's list holds. */
export const MAX_CONTACTS = 10_000;

const details = z.array(z.string().trim().min(1).max(200)).max(20);

/** People read from a contacts file in the browser, or one typed in. */
export const foundContacts = z
  .array(
    z
      .strictObject({
        name: z.string().trim().max(200),
        emails: details,
        phones: details,
        link: z.url({ protocol: /^https$/, hostname: /(^|\.)linkedin\.com$/ }).max(500).nullable(),
      })
      .refine((c) => c.name || c.emails.length),
  )
  .max(500);

const str = (v: unknown) => (v == null ? null : String(v));
const toContact = (r: Record<string, unknown>): Contact => ({
  id: String(r.id),
  name: String(r.name),
  email: str(r.email),
  phone: str(r.phone),
  link: str(r.link),
  closeness: str(r.closeness) as Closeness | null,
  writtenAt: str(r.written_at),
  followedUpAt: str(r.followed_up_at),
  repliedAt: str(r.replied_at),
});

type Drafts = Partial<Record<DraftKind, string>>;

export function contactStore(db: Client, userId: string, now: () => Date = () => new Date()) {
  const LIST = { sql: 'SELECT * FROM contacts WHERE user_id = ? ORDER BY name COLLATE NOCASE, email, id', args: [userId] };
  const change = async (id: string, set: string, args: (string | null)[] = []) =>
    (await db.execute({ sql: `UPDATE contacts SET ${set} AND id = ? AND user_id = ?`, args: [...args, id, userId] })).rowsAffected === 1;
  const messages = async (): Promise<{ about: AboutWork; drafts: Drafts }> => {
    const r = (await db.execute({ sql: 'SELECT about, drafts FROM contact_messages WHERE user_id = ?', args: [userId] })).rows[0];
    return r ? { about: JSON.parse(String(r.about)), drafts: JSON.parse(String(r.drafts)) } : { about: NO_ABOUT, drafts: {} };
  };
  const saveMessages = async (about: AboutWork, drafts: Drafts) => {
    await db.execute({
      sql: `INSERT INTO contact_messages (user_id, about, drafts, updated_at) VALUES (?, ?, ?, ?)
            ON CONFLICT (user_id) DO UPDATE SET about = excluded.about, drafts = excluded.drafts, updated_at = excluded.updated_at`,
      args: [userId, JSON.stringify(about), JSON.stringify(drafts), now().toISOString()],
    });
  };

  return {
    async list(): Promise<Contact[]> {
      return (await db.execute(LIST)).rows.map(toContact);
    },

    /** Adds the people not on the list yet, and fills in details the list lacks. Null when the list would be too long. */
    async add(found: FoundContact[], closeness: Closeness | null = null): Promise<{ added: number; already: number } | null> {
      const tx = await db.transaction('write');
      try {
        const list = (await tx.execute(LIST)).rows.map(toContact);
        const { add, fill, already } = mergeContacts(list, found);
        if (list.length + add.length > MAX_CONTACTS) return null;
        const at = now().toISOString();
        await tx.batch([
          ...add.map((c) => ({
            sql: 'INSERT INTO contacts (id, user_id, name, email, phone, link, closeness, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
            args: [randomUUID(), userId, c.name, c.emails[0] ?? null, c.phones[0] ?? null, c.link, closeness, at],
          })),
          ...fill.map((c) => ({ sql: 'UPDATE contacts SET email = ?, phone = ?, link = ? WHERE id = ?', args: [c.email, c.phone, c.link, c.id] })),
        ]);
        await tx.commit();
        return { added: add.length, already };
      } finally {
        tx.close();
      }
    },

    sort: (id: string, closeness: Closeness) => change(id, 'closeness = ? WHERE true', [closeness]),

    /** The builder wrote to them. Pressing twice changes nothing, and someone who replied gets no follow-up. */
    wrote: (id: string, kind: 'first' | 'follow') =>
      kind === 'first'
        ? change(id, 'written_at = ? WHERE written_at IS NULL', [now().toISOString()])
        : change(id, 'followed_up_at = ? WHERE written_at IS NOT NULL AND followed_up_at IS NULL AND replied_at IS NULL', [now().toISOString()]),

    replied: (id: string) => change(id, 'replied_at = ? WHERE written_at IS NOT NULL AND replied_at IS NULL', [now().toISOString()]),

    /** Takes back the last mark: replied, then followed up, then written. */
    undo: (id: string) =>
      change(
        id,
        `written_at = CASE WHEN replied_at IS NULL AND followed_up_at IS NULL THEN NULL ELSE written_at END,
         followed_up_at = CASE WHEN replied_at IS NULL THEN NULL ELSE followed_up_at END,
         replied_at = NULL WHERE true`,
      ),

    async remove(id: string): Promise<boolean> {
      return (await db.execute({ sql: 'DELETE FROM contacts WHERE id = ? AND user_id = ?', args: [id, userId] })).rowsAffected === 1;
    },

    messages,

    async saveAbout(about: AboutWork): Promise<void> {
      await saveMessages(about, (await messages()).drafts);
    },

    /** Keeps the builder's own words for a draft. Empty, or the same as Prepwon's, goes back to Prepwon's. */
    async saveDraft(kind: DraftKind, text: string): Promise<void> {
      const { about, drafts } = await messages();
      const { [kind]: _, ...others } = drafts;
      const own = text.replaceAll('\r\n', '\n').trim();
      await saveMessages(about, own && own !== draftFor(kind, about) ? { ...others, [kind]: own } : others);
    },
  };
}
