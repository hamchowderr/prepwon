import type { ControlDb } from "@prepwon/db";
import type { Notice } from "@/lib/notices";

type Client = Awaited<ReturnType<ControlDb["openOrgDb"]>>;

/** The member's newest notices, their own and the org-wide ones, each marked when it is new to them. */
export async function noticesFor(db: Client, userId: string, limit = 20): Promise<Notice[]> {
  const { rows } = await db.execute({
    sql: `SELECT id, kind, text, link, created_at,
        created_at > COALESCE((SELECT seen_at FROM notices_seen WHERE user_id = ?), '') AS unread
      FROM notices WHERE user_id IS NULL OR user_id = ? ORDER BY created_at DESC LIMIT ?`,
    args: [userId, userId, limit],
  });
  return rows.map((r) => ({
    id: String(r.id),
    kind: String(r.kind),
    text: String(r.text),
    link: typeof r.link === "string" ? r.link : null,
    createdAt: String(r.created_at),
    unread: Number(r.unread) === 1,
  }));
}

/** Marks a notice and everything older as read, for this member only. One that arrived after it stays new. */
export async function markNoticesSeen(db: Client, userId: string, newestId: string): Promise<void> {
  await db.execute({
    sql: `INSERT INTO notices_seen (user_id, seen_at)
      SELECT ?, created_at FROM notices WHERE id = ? AND (user_id IS NULL OR user_id = ?)
      ON CONFLICT (user_id) DO UPDATE SET seen_at = MAX(seen_at, excluded.seen_at)`,
    args: [userId, newestId, userId],
  });
}
