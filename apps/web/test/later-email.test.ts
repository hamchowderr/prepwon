import { join } from "node:path";
import { type ControlDb, openControlDb } from "@prepwon/db";
import { afterEach, describe, expect, it } from "vitest";
import { quietEmailFor, saveOutcome } from "@/lib/server/deals";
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
    const email = { to: "dana@ridge.example", subject: "Still on your list?", body: "Hi Dana" };
    expect(await quietEmailFor(db, "bk1")).toEqual(email);
    await save("open", "2026-12-05T10:00:00Z");
    expect(await quietEmailFor(db, "bk1")).toEqual(email);
    expect(await quietEmailFor(db, "other")).toBeNull();
  });

  it("goes away once the rep records what happened next", async () => {
    const { db, save } = await setup();
    await save("open", "2026-12-11T10:00:00Z");
    expect(await quietEmailFor(db, "bk1")).toBeNull();
  });

  it.each(["won", "lost"] as const)("never shows on a %s deal", async (stage) => {
    const { db, save } = await setup();
    await save(stage, "2026-12-05T10:00:00Z");
    expect(await quietEmailFor(db, "bk1")).toBeNull();
  });
});
