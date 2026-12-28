import { join } from "node:path";
import { type ControlDb, openControlDb } from "@prepwon/db";
import { afterEach, describe, expect, it } from "vitest";
import { laterEmailFor, saveOutcome } from "@/lib/server/deals";
import { tempDir } from "./helpers";

const opened: ControlDb[] = [];
afterEach(() => {
  for (const db of opened.splice(0)) db.close();
});

async function setup() {
  const dir = tempDir();
  const control = openControlDb({ url: `file:${join(dir, "control.db")}`, dataDir: join(dir, "orgs") });
  opened.push(control);
  await control.migrate();
  const db = await control.openOrgDb((await control.createOrg({ name: "Acme Automation" })).id);
  await db.execute("INSERT INTO bookings (id, created_at, payload, prospect_email, starts_at) VALUES ('bk1', 'x', '{}', 'dana@ridge.example', '2026-12-01T15:00:00Z')");
  await db.execute("INSERT INTO later_emails (booking_id, kind, subject, body, created_at) VALUES ('bk1', 'quiet', 'Still on your list?', 'Hi Dana', '2026-12-10T16:00:00.000Z')");
  const save = (stage: "open" | "won" | "lost", at: string) => saveOutcome(db, "bk1", { stage, reason: "r", nextStep: null, nextAt: null, value: null, monthly: null }, "u1", new Date(at));
  return { db, save };
}

describe("the email for a quiet deal", () => {
  it("shows with the prospect's address, with or without a recorded outcome", async () => {
    const { db, save } = await setup();
    const email = { offer: null, to: "dana@ridge.example", subject: "Still on your list?", body: "Hi Dana" };
    expect(await laterEmailFor(db, "bk1")).toEqual(email);
    await save("open", "2026-12-05T10:00:00Z");
    expect(await laterEmailFor(db, "bk1")).toEqual(email);
    expect(await laterEmailFor(db, "other")).toBeNull();
  });

  it("goes away once the rep records what happened next", async () => {
    const { db, save } = await setup();
    await save("open", "2026-12-11T10:00:00Z");
    expect(await laterEmailFor(db, "bk1")).toBeNull();
  });

  it.each(["won", "lost"] as const)("never shows on a %s deal", async (stage) => {
    const { db, save } = await setup();
    await save(stage, "2026-12-05T10:00:00Z");
    expect(await laterEmailFor(db, "bk1")).toBeNull();
  });
});

describe("the next offer for a won client", () => {
  it("shows its service on a won deal only, until the outcome changes", async () => {
    const { db, save } = await setup();
    await db.execute("INSERT INTO later_emails (booking_id, kind, about, subject, body, created_at) VALUES ('bk1', 'next_offer', 'Quote Follow-Up', 'One more thing', 'Hi', '2026-12-20T16:00:00.000Z')");
    expect((await laterEmailFor(db, "bk1"))?.offer).toBeNull();
    await save("won", "2026-12-12T10:00:00Z");
    expect(await laterEmailFor(db, "bk1")).toEqual({ offer: "Quote Follow-Up", to: "dana@ridge.example", subject: "One more thing", body: "Hi" });
    await save("won", "2026-12-21T10:00:00Z");
    expect(await laterEmailFor(db, "bk1")).toBeNull();
  });
});
