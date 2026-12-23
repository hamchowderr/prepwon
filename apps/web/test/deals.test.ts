import { join } from "node:path";
import { type ControlDb, openControlDb } from "@prepwon/db";
import { afterEach, describe, expect, it } from "vitest";
import { dealFor, listDeals, saveOutcome } from "@/lib/server/deals";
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
  const book = async (id: string, name: string, report?: object) => {
    const startsAt = "2026-12-10T15:00:00Z";
    await db.execute({
      sql: "INSERT INTO bookings (id, created_at, payload, prospect_email, starts_at) VALUES (?, ?, ?, ?, ?)",
      args: [id, startsAt, JSON.stringify({ prospectName: name }), `${id}@prospect.example`, startsAt],
    });
    if (report)
      await db.execute({ sql: "INSERT INTO reports (id, booking_id, status, content, created_at, updated_at) VALUES (?, ?, 'ready', ?, 'x', 'x')", args: [`r-${id}`, id, JSON.stringify(report)] });
  };
  return { db, book };
}

const won = { stage: "won" as const, reason: "Saw the missed calls", nextStep: null, nextAt: null, value: 4500, monthly: 497 };

describe("deals", () => {
  it("refuses a booking that is not in the org", async () => {
    const { db } = await orgDb();
    expect(await saveOutcome(db, "missing", won, "u1")).toBe(false);
    expect(await listDeals(db)).toEqual([]);
  });

  it("saves an outcome with the report's playbook and replaces it on a second save", async () => {
    const { db, book } = await orgDb();
    await book("bk1", "Dana Ortiz", { company: { name: "Ridge Roofing Co" }, focus: { lever: "conv", playbook: "Roofing" } });
    const t1 = new Date("2026-12-11T10:00:00Z");
    const open = { stage: "open" as const, reason: null, nextStep: "Send the follow-up page", nextAt: "2026-12-12", value: null, monthly: null };
    expect(await saveOutcome(db, "bk1", open, "u1", t1)).toBe(true);
    expect(await dealFor(db, "bk1")).toMatchObject({ stage: "open", nextStep: "Send the follow-up page", nextAt: "2026-12-12", playbook: "Roofing", company: "Ridge Roofing Co", prospect: "Dana Ortiz" });

    await saveOutcome(db, "bk1", won, "u2", new Date("2026-12-14T10:00:00Z"));
    const deal = await dealFor(db, "bk1");
    expect(deal).toMatchObject({ ...won, playbook: "Roofing", updatedAt: "2026-12-14T10:00:00.000Z" });
    const row = (await db.execute("SELECT created_at, updated_by, lever FROM deals")).rows[0];
    expect(row).toMatchObject({ created_at: t1.toISOString(), updated_by: "u2", lever: "conv" });
  });

  it("lists deals last changed first, naming the prospect when there is no report", async () => {
    const { db, book } = await orgDb();
    await book("a", "Ann Able");
    await book("b", "Ben Best", { company: { name: "Best Dental" }, focus: null });
    await saveOutcome(db, "a", { ...won, stage: "lost", reason: "Price" }, "u1", new Date("2026-12-11T00:00:00Z"));
    await saveOutcome(db, "b", won, "u1", new Date("2026-12-12T00:00:00Z"));
    const deals = await listDeals(db);
    expect(deals.map((d) => [d.bookingId, d.company, d.stage, d.playbook])).toEqual([
      ["b", "Best Dental", "won", null],
      ["a", "Ann Able", "lost", null],
    ]);
  });
});
