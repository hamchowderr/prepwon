import { join } from "node:path";
import { type ControlDb, openControlDb } from "@prepwon/db";
import type { Line, PracticeReview } from "@prepwon/domain";
import { afterEach, describe, expect, it, vi } from "vitest";
import { startNow, startOnArrival } from "@/lib/practice-start";
import { bestByIndustry, clock, missesLeft, practiceAgain, practiceChoice, practiceMisses, quotedAt } from "@/lib/practice";
import { missedInPractice, practiceCall, practiceCalls, practiceState, progressByUser, rerunReview } from "@/lib/server/practice";
import { tempDir } from "./helpers";

const env = { PREPWON_API_URL: "https://api.test" };
const answers = (status: number, body: unknown) => vi.fn<typeof fetch>(async () => Response.json(body, { status }));

/** A review that found these numbers, and the problem and next step if asked. */
function reviewed(found: string[], { problem = false, nextStep = false } = {}): PracticeReview {
  const quote = { rep: "Q", owner: "A" };
  return {
    repPercent: 50,
    numbers: (["leads", "conv", "tx", "sale", "margin"] as const).map((lever) => ({ lever, question: `Ask ${lever}?`, found: found.includes(lever) ? quote : null })),
    problem: { lever: "conv", text: "Calls are missed.", question: "Ask the problem?", found: problem ? quote : null },
    nextStep: nextStep ? quote : null,
  };
}

describe("practice calls in the web app", () => {
  it("asks the server whether a call can start", async () => {
    const ready = answers(200, { ready: true, audio: true });
    expect(await practiceState("org_1", "bk1", "c=1", env, ready)).toEqual({ state: "ready", audio: true });
    expect(String(ready.mock.calls[0]![0])).toBe("https://api.test/orgs/org_1/bookings/bk1/practice");
    expect(await practiceState("org_1", "bk1", null, env, answers(200, { ready: false }))).toEqual({ state: "waiting", audio: false });
    expect(await practiceState("org_1", "bk1", null, env, answers(503, {}))).toEqual({ state: "off", audio: false });
    expect(await practiceState("org_1", "bk1", null, {})).toEqual({ state: "off", audio: false });
    expect(await practiceState("org_1", null, "c=1", env, ready)).toEqual({ state: "ready", audio: true });
    expect(String(ready.mock.calls[1]![0])).toBe("https://api.test/orgs/org_1/practice");
  });

  it("asks the server to write a review again", async () => {
    const ok = answers(202, { ok: true });
    expect(await rerunReview("org_1", "pc1", "c=1", env, ok)).toBe(true);
    expect(String(ok.mock.calls[0]![0])).toBe("https://api.test/orgs/org_1/practice/pc1/review");
    expect(await rerunReview("org_1", "pc1", "c=1", env, answers(409, {}))).toBe(false);
  });

  it("reads the industry and mood in an address, and refuses ones it does not have", () => {
    expect(practiceChoice("roofing", "busy")).toMatchObject({ industry: { id: "roofing", name: "Roofing" }, manner: { id: "busy", mood: "Busy" } });
    for (const [industry, mood] of [["mortgage", "busy"], ["roofing", "angry"], [undefined, undefined]]) expect(practiceChoice(industry, mood)).toBeNull();
  });

  it("goes back to the same industry and mood, or to the picker when they are not known", () => {
    expect(practiceAgain({ industry: "Med Spas", manner: "burned" })).toMatch(/^\/app\/practice\/industry\?industry=[\w-]+&mood=burned$/);
    expect(practiceAgain({ industry: null, manner: null })).toBe("/app/practice");
  });

  it("starts a call once, and only at the address it was asked for", () => {
    startOnArrival("/a");
    expect([startNow("/a"), startNow("/a")]).toEqual([true, false]);
    startOnArrival("/a");
    expect([startNow("/b"), startNow("/a")]).toEqual([false, false]);
  });

  it("keeps the best call in each industry", () => {
    const review = (found: number) => ({ numbers: [0, 1, 2, 3, 4].map((i) => ({ found: i < found ? {} : null })) }) as unknown as PracticeReview;
    const call = (industry: string | null, r: PracticeReview | null) => ({ owner: { industry }, review: r });
    expect(bestByIndustry([call("Dental", review(2)), call("Dental", review(4)), call("Dental", null), call("Gyms", review(0)), call(null, review(5))])).toEqual({ Dental: 4, Gyms: 0 });
  });

  it("finds where a quote was said, by its closest question and answer when lines repeat", () => {
    const line = (rep: boolean, text: string, at: number): Line => ({ speaker: rep ? "You" : "Robin", text, at, rep });
    const lines = [line(false, "Hello?", 0), line(true, "How many?", 2), line(false, "Sorry?", 3), line(false, "What?", 4), line(true, "How many?", 5), line(false, "Sixty.", 6), line(false, "Friday at ten?", 7), line(true, "Yes.", 8)];
    expect(quotedAt(lines, { rep: "How many?", owner: "Sixty." })).toBe(4);
    expect(quotedAt(lines, { rep: "Yes.", owner: "Friday at ten?" })).toBe(6);
    expect(quotedAt(lines, { rep: "Sixty.", owner: "How many?" })).toBeNull();
    expect(quotedAt([], { rep: "How many?", owner: "Sixty." })).toBeNull();
  });

  it("counts a part as missed when most of the calls missed it, and a problem only from the booking's own practice", () => {
    const all = reviewed(["leads", "conv", "tx", "sale", "margin"], { problem: true, nextStep: true });
    expect(practiceMisses("booking", [])).toBeNull();
    expect(practiceMisses("booking", [all])).toBeNull();
    const poor = reviewed(["leads"]);
    expect(practiceMisses("booking", [poor])).toMatchObject({ from: "booking", numbers: [{ lever: "conv" }, { lever: "tx" }, { lever: "sale" }, { lever: "margin", question: "Ask margin?" }], problem: "Ask the problem?", nextStep: true });
    expect(practiceMisses("industry", [all, poor])).toBeNull();
    expect(practiceMisses("industry", [all, poor, poor])).toMatchObject({ from: 3, problem: null, nextStep: true });
    expect(practiceMisses("industry", [all, poor, poor])?.numbers.map((n) => n.lever)).toEqual(["conv", "tx", "sale", "margin"]);
  });

  it("leaves out what an earlier real call already answered", () => {
    const missed = practiceMisses("booking", [reviewed(["leads"], { nextStep: true })]);
    const said = (key: "conv" | "tx" | "sale" | "margin") => ({ key, value: 1, quote: "Q", on: "2026-12-10T15:00:00Z" });
    expect(missesLeft(missed, null)).toBe(missed);
    expect(missesLeft(missed, { numbers: [said("conv")], answered: [{ question: "Ask tx?", answer: "A" }, { question: "Ask the problem?", answer: "A" }] })).toMatchObject({ numbers: [{ lever: "sale" }, { lever: "margin" }], problem: null });
    expect(missesLeft(missed, { numbers: [said("conv"), said("tx"), said("sale"), said("margin")], answered: [{ question: "Ask the problem?", answer: "A" }] })).toBeNull();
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
    const add = (id: string, userId: string, startedAgo: number | null, reviewStatus: string | null, reviewedAgo = 0, seconds: number | null = null) =>
      db.execute({
        sql: "INSERT INTO practice_calls (id, booking_id, user_id, status, owner, created_at, started_at, review_status, review, reviewed_at, seconds) VALUES (?, 'bk1', ?, ?, '{}', ?, ?, ?, ?, ?, ?)",
        args: [id, userId, startedAgo === null ? "waiting" : reviewStatus ? "done" : "live", ago(startedAgo ?? 1), startedAgo === null ? null : ago(startedAgo), reviewStatus, reviewStatus === "ready" ? '{"repPercent":50}' : null, reviewStatus && ago(reviewedAgo), seconds],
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

  it("keeps every call reachable, however many there are", async () => {
    const { db, add } = await orgDb();
    for (let i = 0; i < 23; i++) await add(`n${i}`, "rep", 30 + i, "short");
    expect(await practiceCalls(db, "bk1", { userId: "rep", owner: false }, NOW)).toHaveLength(23);
  });

  it("gives everything said on one call, and nothing while its words are not in", async () => {
    const { db, add } = await orgDb();
    await add("a", "rep", 50, "short");
    const viewer = { userId: "rep", owner: false };
    expect((await practiceCall(db, "a", viewer, NOW))?.lines).toEqual([]);
    const lines = [{ speaker: "Robin", text: "Hello?", at: 1, rep: false }];
    await db.execute({ sql: "UPDATE practice_calls SET transcript = ? WHERE id = 'a'", args: [JSON.stringify(lines)] });
    expect((await practiceCall(db, "a", viewer, NOW))?.lines).toEqual(lines);
    expect(await practiceCall(db, "a", { userId: "other", owner: false }, NOW)).toBeNull();
  });

  it("takes what was missed from the user's latest practice of the booking, else from their calls in its industry", async () => {
    const { db } = await orgDb();
    let n = 0;
    const add = (userId: string, bookingId: string | null, industry: string, startedAgo: number, review: PracticeReview) =>
      db.execute({
        sql: "INSERT INTO practice_calls (id, booking_id, user_id, status, owner, created_at, started_at, review_status, review, reviewed_at) VALUES (?, ?, ?, 'done', ?, ?, ?, 'ready', ?, ?)",
        args: [`m${n++}`, bookingId, userId, JSON.stringify({ industry }), ago(startedAgo), ago(startedAgo), JSON.stringify(review), ago(startedAgo)],
      });
    const missed = async (userId = "rep", industry: string | null = "Residential roofing contractor") => (await missedInPractice(db, { bookingId: "bk1", industry, userId }))?.numbers.map((m) => m.lever) ?? null;
    expect(await missed()).toBeNull();
    await add("rep", null, "Dental", 10, reviewed([]));
    expect(await missed()).toBeNull();
    // Only the latest three in the industry count.
    await add("rep", null, "Roofing", 90, reviewed([]));
    for (const at of [80, 70, 60]) await add("rep", null, "Roofing", at, reviewed(["leads", "conv", "tx", "sale"]));
    expect(await missed()).toEqual(["margin"]);
    expect(await missed("rep", null)).toBeNull();
    expect(await missed("teammate")).toBeNull();
    // Practicing this booking replaces them, and a better call takes the marks away.
    await add("rep", "bk1", "Roofing", 50, reviewed(["margin"]));
    expect(await missed()).toEqual(["leads", "conv", "tx", "sale"]);
    await add("rep", "bk1", "Roofing", 40, reviewed(["leads", "conv", "tx", "sale", "margin"], { problem: true, nextStep: true }));
    expect(await missed()).toBeNull();
  });

  it("counts each person's latest ten reviewed calls, and shows a rep only their own", async () => {
    const { db, add } = await orgDb();
    const review = (id: string, found: string[]) => db.execute({ sql: "UPDATE practice_calls SET review = ? WHERE id = ?", args: [JSON.stringify(reviewed(found)), id] });
    for (let i = 0; i < 12; i++) {
      await add(`r${i}`, "rep", 10 + i, "ready");
      // The two oldest found everything, and are left out.
      await review(`r${i}`, i < 10 ? ["leads"] : ["leads", "conv", "tx", "sale", "margin"]);
    }
    await add("short", "rep", 1, "short");
    await add("o1", "other", 5, "ready");
    await review("o1", ["margin"]);
    const mine = await progressByUser(db, { userId: "rep", owner: false });
    expect([...mine.keys()]).toEqual(["rep"]);
    expect(mine.get("rep")).toMatchObject({ calls: 10, weakest: "conv", problem: 0, nextStep: 0 });
    expect(mine.get("rep")!.numbers.map((n) => n.found)).toEqual([10, 0, 0, 0, 0]);
    const all = await progressByUser(db, { userId: "boss", owner: true });
    expect([...all.keys()].sort()).toEqual(["other", "rep"]);
    expect(all.get("other")).toMatchObject({ calls: 1, weakest: null });
  });

  it("lists every call with who the owner was, or one booking's", async () => {
    const { db, add } = await orgDb();
    await add("booked", "rep", 50, "ready");
    await db.execute({
      sql: "INSERT INTO practice_calls (id, booking_id, user_id, status, owner, created_at, started_at) VALUES ('open', NULL, 'rep', 'live', ?, ?, ?)",
      args: [JSON.stringify({ name: "Avery Example", business: "Example Roofing", industry: "Roofing", manner: "busy" }), ago(5), ago(5)],
    });
    const viewer = { userId: "rep", owner: false };
    expect((await practiceCalls(db, null, viewer, NOW)).map((c) => [c.id, c.bookingId, c.owner])).toEqual([
      ["open", null, { name: "Avery Example", business: "Example Roofing", industry: "Roofing", manner: "busy" }],
      ["booked", "bk1", { name: null, business: null, industry: null, manner: null }],
    ]);
    expect((await practiceCalls(db, "bk1", viewer, NOW)).map((c) => [c.id, c.owner])).toEqual([["booked", { name: null, business: null, industry: null, manner: null }]]);
  });

  it("says where each review stands", async () => {
    const { db, add } = await orgDb();
    await add("live", "rep", 5, null);
    await add("lost", "rep", 25, null);
    await add("writing", "rep", 5, "writing", 1);
    await add("stuck", "rep", 5, "writing", 3);
    await add("failed", "rep", 5, "failed");
    await add("short", "rep", 5, "short");
    await add("silent", "rep", 6, "short", 0, 182);
    const states = Object.fromEntries((await practiceCalls(db, "bk1", { userId: "rep", owner: false }, NOW)).map((c) => [c.id, c.state]));
    expect(states).toEqual({ live: "arriving", lost: "lost", writing: "writing", stuck: "failed", failed: "failed", short: "short", silent: "unheard" });
  });
});
