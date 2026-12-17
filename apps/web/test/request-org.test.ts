import { join } from "node:path";
import { type ControlDb, openControlDb } from "@prepwon/db";
import { afterEach, describe, expect, it } from "vitest";
import { openOrgId, orgForUser } from "@/lib/server/request-org";
import { tempDir } from "./helpers";

const opened: ControlDb[] = [];
afterEach(() => {
  for (const db of opened.splice(0)) db.close();
});

async function twoCompanies() {
  const dir = tempDir();
  const db = openControlDb({ url: `file:${join(dir, "control.db")}`, dataDir: join(dir, "orgs") });
  opened.push(db);
  await db.migrate();
  const first = await db.createOrg({ name: "First", website: "https://first.example" });
  const second = await db.createOrg({ name: "Second", website: "https://second.example" });
  const other = await db.createOrg({ name: "Not Mine", website: "https://other.example" });
  await db.addMember(first.id, "rep", "owner");
  await db.addMember(second.id, "rep", "member");
  return { db, first, second, other };
}

describe("the company a live call or follow-up request acts on", () => {
  it("reads pw_org from the Cookie header", () => {
    expect(openOrgId("a=1; pw_org=org_2; b=3")).toBe("org_2");
    expect(openOrgId("better-auth.session=x")).toBeNull();
    expect(openOrgId(null)).toBeNull();
  });

  it("is the open company, not the first, when the rep has switched", async () => {
    const { db, second } = await twoCompanies();
    expect((await orgForUser(db, "rep", `better-auth.session=x; pw_org=${second.id}`))?.name).toBe("Second");
  });

  it("falls back to the first company without the cookie, or for one the rep doesn't belong to", async () => {
    const { db, other } = await twoCompanies();
    expect((await orgForUser(db, "rep", null))?.name).toBe("First");
    expect((await orgForUser(db, "rep", `pw_org=${other.id}`))?.name).toBe("First");
  });
});
