import { join } from "node:path";
import { type ControlDb, openControlDb } from "@prepwon/db";
import { afterEach, describe, expect, it, vi } from "vitest";
import { clock } from "@/lib/practice";
import { practiceCall, practiceCalls, practiceState, rerunReview } from "@/lib/server/practice";
import { tempDir } from "./helpers";

const env = { PREPWON_API_URL: "https://api.test" };
const answers = (status: number, body: unknown) => vi.fn<typeof fetch>(async () => Response.json(body, { status }));

describe("practice calls in the web app", () => {
  it("asks the server whether a call can start", async () => {
    const ready = answers(200, { ready: true });
    expect(await practiceState("org_1", "bk1", "c=1", env, ready)).toBe("ready");
    expect(String(ready.mock.calls[0]![0])).toBe("https://api.test/orgs/org_1/bookings/bk1/practice");
    expect(await practiceState("org_1", "bk1", null, env, answers(200, { ready: false }))).toBe("waiting");
    expect(await practiceState("org_1", "bk1", null, env, answers(503, {}))).toBe("off");
    expect(await practiceState("org_1", "bk1", null, {})).toBe("off");
  });

  it("asks the server to write a review again", async () => {
    const ok = answers(202, { ok: true });
    expect(await rerunReview("org_1", "pc1", "c=1", env, ok)).toBe(true);
    expect(String(ok.mock.calls[0]![0])).toBe("https://api.test/orgs/org_1/practice/pc1/review");
    expect(await rerunReview("org_1", "pc1", "c=1", env, answers(409, {}))).toBe(false);
  });

  it("shows seconds as a call timer", () => {
    expect([0, 9, 75, 900].map(clock)).toEqual(["0:00", "0:09", "1:15", "15:00"]);
  });
});

describe("past practice calls", () => {
  const opened: ControlDb[] = [];
  afterEach(() => {
    for (const db of opened.splice(0)) db.close();
  });
  const NOW = Date.parse("2026-12-22T12:00:00Z");
  const ago = (minutes: number) => new Date(NOW - minutes * 60_000).toISOString();

  async function orgDb() {
    const dir = tempDir();
    const control = openControlDb({ url: `file:${join(dir, "control.db")}`, dataDir: join(dir, "orgs") });
    opened.push(control);
    await control.migrate();
    const db = await control.openOrgDb((await control.createOrg({ name: "Acme Automation" })).id);
    await db.execute({ sql: "INSERT INTO bookings (id, created_at, payload) VALUES ('bk1', ?, '{}')", args: [ago(600)] });
    const add = (id: string, userId: string, startedAgo: number | null, reviewStatus: string | null, reviewedAgo = 0) =>
      db.execute({
        sql: "INSERT INTO practice_calls (id, booking_id, user_id, status, owner, created_at, started_at, review_status, review, reviewed_at) VALUES (?, 'bk1', ?, ?, '{}', ?, ?, ?, ?, ?)",
        args: [id, userId, startedAgo === null ? "waiting" : reviewStatus ? "done" : "live", ago(startedAgo ?? 1), startedAgo === null ? null : ago(startedAgo), reviewStatus, reviewStatus === "ready" ? '{"repPercent":50}' : null, reviewStatus && ago(reviewedAgo)],
      });
    return { db, add };
  }

  it("shows a rep their own and an owner everyone's, newest first, without calls that never connected", async () => {
    const { db, add } = await orgDb();
    await add("a", "rep", 50, "ready");
    await add("b", "other", 40, "ready");
    await add("c", "rep", null, null);
    const ids = async (viewer: { userId: string; owner: boolean }) => (await practiceCalls(db, "bk1", viewer, NOW)).map((c) => c.id);
    expect(await ids({ userId: "rep", owner: false })).toEqual(["a"]);
    expect(await ids({ userId: "boss", owner: true })).toEqual(["b", "a"]);
    expect(await practiceCall(db, "b", { userId: "rep", owner: false }, NOW)).toBeNull();
    expect((await practiceCall(db, "b", { userId: "boss", owner: true }, NOW))?.review).toEqual({ repPercent: 50 });
  });

  it("says where each review stands", async () => {
    const { db, add } = await orgDb();
    await add("live", "rep", 5, null);
    await add("lost", "rep", 25, null);
    await add("writing", "rep", 5, "writing", 1);
    await add("stuck", "rep", 5, "writing", 3);
    await add("failed", "rep", 5, "failed");
    await add("short", "rep", 5, "short");
    const states = Object.fromEntries((await practiceCalls(db, "bk1", { userId: "rep", owner: false }, NOW)).map((c) => [c.id, c.state]));
    expect(states).toEqual({ live: "arriving", lost: "lost", writing: "writing", stuck: "failed", failed: "failed", short: "short" });
  });
});
