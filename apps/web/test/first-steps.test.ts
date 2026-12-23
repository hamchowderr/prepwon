import { join } from "node:path";
import { openControlDb } from "@prepwon/db";
import { expect, it } from "vitest";
import { firstStepsDone } from "@/lib/server/first-steps";
import { tempDir } from "./helpers";

it("ticks a first step only once the company has done it", async () => {
  const dir = tempDir();
  const control = openControlDb({ url: `file:${join(dir, "control.db")}`, dataDir: join(dir, "orgs") });
  try {
    await control.migrate();
    const db = await control.openOrgDb((await control.createOrg({ name: "Acme Automation" })).id);
    expect(await firstStepsDone(db)).toEqual({ calendar: false, services: false });

    // A calendar whose sign-in broke is not done: no bookings arrive from it.
    await db.execute("INSERT INTO calendars (id, user_id, platform, status, created_at, updated_at) VALUES ('c1', 'u1', 'google_calendar', 'disconnected', 'x', 'x')");
    expect(await firstStepsDone(db)).toEqual({ calendar: false, services: false });
    await db.execute("UPDATE calendars SET status = 'connected' WHERE id = 'c1'");
    expect(await firstStepsDone(db)).toEqual({ calendar: true, services: false });
    await db.execute("INSERT INTO services (id, name, lever, does, created_at, updated_at) VALUES ('s1', 'Text Back', 'conv', 'Does it.', 'x', 'x')");
    expect(await firstStepsDone(db)).toEqual({ calendar: true, services: true });
  } finally {
    control.close();
  }
});
