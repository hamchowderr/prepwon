import { join } from "node:path";
import { type ControlDb, openControlDb } from "@prepwon/db";
import { afterEach, describe, expect, it } from "vitest";
import { chooseVersion, reportVersions } from "@/lib/server/report-versions";
import { tempDir } from "./helpers";

const opened: ControlDb[] = [];
afterEach(() => {
  for (const db of opened.splice(0)) db.close();
});

/** Two bookings: `b1` with two saved runs and the newer in use, `b2` with one. */
async function twoRuns() {
  const dir = tempDir();
  const control = openControlDb({ url: `file:${join(dir, "control.db")}`, dataDir: join(dir, "orgs") });
  opened.push(control);
  await control.migrate();
  const db = await control.openOrgDb((await control.createOrg({ name: "Acme" })).id);
  for (const [booking, runs] of [["b1", ["r1", "r2"]], ["b2", ["r3"]]] as const) {
    await db.execute({ sql: "INSERT INTO bookings (id, created_at, payload) VALUES (?, 'x', '{}')", args: [booking] });
    for (const [i, id] of runs.entries())
      await db.execute({ sql: "INSERT INTO report_versions (id, booking_id, status, content, made_at) VALUES (?, ?, ?, ?, ?)", args: [id, booking, i ? "incomplete" : "ready", JSON.stringify({ run: id }), `2026-12-2${i}T10:00:00.000Z`] });
    await db.execute({
      sql: "INSERT INTO reports (id, booking_id, status, content, run, version_id, created_at, updated_at) VALUES (?, ?, 'ready', '{}', '{\"failed\":\"x\"}', ?, 'x', 'x')",
      args: [`rep-${booking}`, booking, runs.at(-1)!],
    });
  }
  const report = async () => (await db.execute("SELECT status, content, run, version_id FROM reports WHERE booking_id = 'b1'")).rows[0]!;
  return { db, report };
}

describe("report versions", () => {
  it("lists a booking's runs newest first and marks the one in use", async () => {
    const { db } = await twoRuns();
    expect(await reportVersions(db, "b1")).toEqual([
      { id: "r2", madeAt: "2026-12-21T10:00:00.000Z", status: "incomplete", used: true },
      { id: "r1", madeAt: "2026-12-20T10:00:00.000Z", status: "ready", used: false },
    ]);
  });

  it("puts the chosen run in the report every screen reads", async () => {
    const { db, report } = await twoRuns();
    expect(await chooseVersion(db, "b1", "r1")).toBe(true);
    expect(await report()).toMatchObject({ status: "ready", content: '{"run":"r1"}', run: null, version_id: "r1" });
    expect((await reportVersions(db, "b1")).map((v) => v.used)).toEqual([false, true]);
  });

  it("changes nothing for another booking's run, an unknown one, or while a report is being made", async () => {
    const { db, report } = await twoRuns();
    const before = await report();
    expect(await chooseVersion(db, "b1", "r3")).toBe(false);
    expect(await chooseVersion(db, "b1", "nope")).toBe(false);
    expect(await report()).toEqual(before);
    await db.execute("UPDATE reports SET status = 'researching'");
    expect(await chooseVersion(db, "b1", "r1")).toBe(false);
  });
});
