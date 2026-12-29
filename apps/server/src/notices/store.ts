import { randomUUID } from 'node:crypto';

import type { ControlDb } from '@prepwon/db';

/** What a notice is about. */
export type NoticeKind = 'notes_ready' | 'notes_failed' | 'bot_joined' | 'page_opened' | 'page_accepted' | 'calendar_disconnected' | 'usage_cap' | 'trial_ending' | 'deal_quiet' | 'next_offer' | 'results_due' | 'unpaid' | 'recording_moved';

export interface NewNotice {
  /** The rep it is for; null tells every member of the org. */
  userId: string | null;
  kind: NoticeKind;
  text: string;
  /** A path in the web app, such as `/app/report/<bookingId>`. */
  link: string | null;
}

export interface Notice extends NewNotice {
  id: string;
  createdAt: string;
}

/** Tells a rep something. The app keeps every notice; other channels get a copy. */
export type Notify = (orgId: string, notice: NewNotice) => Promise<Notice>;

/** The org's `notices` table. */
export function noticeStore(control: ControlDb, now: () => Date = () => new Date()) {
  return {
    async add(orgId: string, notice: NewNotice): Promise<Notice> {
      const saved: Notice = { ...notice, id: randomUUID(), createdAt: now().toISOString() };
      const db = await control.openOrgDb(orgId);
      await db.execute({
        sql: 'INSERT INTO notices (id, user_id, kind, text, link, created_at) VALUES (?, ?, ?, ?, ?, ?)',
        args: [saved.id, saved.userId, saved.kind, saved.text, saved.link, saved.createdAt],
      });
      return saved;
    },

    /** The newest notices for one member: their own and the org-wide ones. */
    async list(orgId: string, userId: string, limit = 20): Promise<Notice[]> {
      const db = await control.openOrgDb(orgId);
      const { rows } = await db.execute({
        sql: 'SELECT * FROM notices WHERE user_id IS NULL OR user_id = ? ORDER BY created_at DESC LIMIT ?',
        args: [userId, limit],
      });
      return rows.map((r) => ({
        id: String(r.id),
        userId: (r.user_id as string | null) ?? null,
        kind: r.kind as NoticeKind,
        text: String(r.text),
        link: (r.link as string | null) ?? null,
        createdAt: String(r.created_at),
      }));
    },
  };
}

/** Copies notices to other channels; a failed copy must never throw. */
export interface NoticeCopies {
  send(orgId: string, notice: NewNotice): Promise<unknown>;
}

/** Keeps each notice in the app, then copies it to the rep's linked chat apps. */
export function appNotifier(control: ControlDb, copies?: NoticeCopies | null, now?: () => Date): Notify {
  const store = noticeStore(control, now);
  return async (orgId, notice) => {
    const saved = await store.add(orgId, notice);
    await copies?.send(orgId, notice).catch((error: unknown) => {
      console.warn(`[NOTICES] copies failed: ${error instanceof Error ? error.message : String(error)}`);
    });
    return saved;
  };
}
