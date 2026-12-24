import { join } from "node:path";
import { type ControlDb, openControlDb } from "@prepwon/db";
import { afterEach, describe, expect, it } from "vitest";
import { newCount } from "@/lib/notices";
import { markNoticesSeen, noticesFor } from "@/lib/server/notices";
import { tempDir } from "./helpers";

const opened: ControlDb[] = [];
afterEach(() => {
  for (const db of opened.splice(0)) db.close();
});

async function orgDb() {
  const dir = tempDir();
  const control = openControlDb({ url: `file:${join(dir, "control.db")}`, dataDir: join(dir, "orgs") });
  opened.push(control);
  await control.migrate();
  const org = await control.createOrg({ name: "Acme Automation" });
  const db = await control.openOrgDb(org.id);
  const add = (id: string, userId: string | null, hour: number) =>
    db.execute({
      sql: "INSERT INTO notices (id, user_id, kind, text, link, created_at) VALUES (?, ?, 'notes_ready', ?, '/app/calls', ?)",
      args: [id, userId, `notice ${id}`, `2026-12-17T${hour}:00:00.000Z`],
    });
  await add("n1", null, 10);
  await add("n2", "sam", 11);
  await add("n3", "olive", 12);
  const unread = async (who: string) => (await noticesFor(db, who)).filter((n) => n.unread).map((n) => n.id);
  return { db, add, unread };
}

describe("notices", () => {
  it("shows a member their own and org-wide notices, newest first, and nobody else's", async () => {
    const { db } = await orgDb();
    expect((await noticesFor(db, "sam")).map((n) => n.id)).toEqual(["n2", "n1"]);
    expect((await noticesFor(db, "olive")).map((n) => n.id)).toEqual(["n3", "n1"]);
    expect((await noticesFor(db, "sam", 1)).map((n) => n.id)).toEqual(["n2"]);
  });

  it("marks them read for the member who opened them, not for a teammate", async () => {
    const { db, unread } = await orgDb();
    expect(await unread("sam")).toEqual(["n2", "n1"]);
    await markNoticesSeen(db, "sam", "n2");
    expect(await unread("sam")).toEqual([]);
    expect(await unread("olive")).toEqual(["n3", "n1"]);
  });

  it("keeps a notice new when it arrived after the ones shown, and never goes back", async () => {
    const { db, add, unread } = await orgDb();
    await add("n4", "sam", 13);
    await markNoticesSeen(db, "sam", "n2");
    expect(await unread("sam")).toEqual(["n4"]);
    await markNoticesSeen(db, "sam", "n4");
    await markNoticesSeen(db, "sam", "n1");
    expect(await unread("sam")).toEqual([]);
  });

  it("marks nothing for a teammate's notice or one that does not exist", async () => {
    const { db, unread } = await orgDb();
    await markNoticesSeen(db, "sam", "n3");
    await markNoticesSeen(db, "sam", "gone");
    expect(await unread("sam")).toEqual(["n2", "n1"]);
  });
});

describe("the number on the bell", () => {
  const list = (unread: number) => Array.from({ length: 12 }, (_, i) => ({ id: `${i}`, kind: "notes_ready", text: "", link: null, createdAt: "", unread: i < unread }));
  it("counts only new ones and stops at 9+", () => {
    expect(newCount([])).toBeNull();
    expect(newCount(list(0))).toBeNull();
    expect(newCount(list(3))).toBe("3");
    expect(newCount(list(12))).toBe("9+");
  });
});
