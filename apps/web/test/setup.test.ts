import { join } from "node:path";
import { betaStore, type ControlDb, openControlDb, orgLibrary } from "@prepwon/db";
import { afterEach, describe, expect, it } from "vitest";
import { addPlaybooks, currentOrg, setupOrg, signUpWebsite, validateSetup } from "@/lib/server/setup";
import { tempDir } from "./helpers";

const opened: ControlDb[] = [];
afterEach(() => {
  for (const db of opened.splice(0)) db.close();
});

async function control(): Promise<ControlDb> {
  const dir = tempDir();
  const db = openControlDb({ url: `file:${join(dir, "control.db")}`, dataDir: join(dir, "orgs") });
  opened.push(db);
  await db.migrate();
  return db;
}

describe("validateSetup", () => {
  it("accepts a name and a website", () => {
    expect(validateSetup({ name: "Sample Co", website: "https://Sample.example/" })).toEqual({});
  });

  it("says how to fix a blank name or a bad website", () => {
    const errors = validateSetup({ name: "  ", website: "sample" });
    expect(errors.name).toMatch(/Enter your company's name/);
    expect(errors.website).toMatch(/doesn't look like a website/);
    expect(validateSetup({ name: "x".repeat(121), website: "" })).toMatchObject({
      name: expect.stringMatching(/under 120/),
      website: expect.stringMatching(/Enter your company's website/),
    });
  });
});

describe("setupOrg", () => {
  it("creates the organisation with the user as owner", async () => {
    const db = await control();
    expect(await currentOrg(db, "user-1")).toBeNull();

    const result = await setupOrg(db, "user-1", { name: " Sample Co ", website: "HTTPS://Sample.example/" });
    expect(result.ok).toBe(true);
    const org = await currentOrg(db, "user-1");
    expect(org).toMatchObject({ name: "Sample Co", website: "sample.example", role: "owner" });
  });

  it("returns errors and creates nothing when the fields are invalid", async () => {
    const db = await control();
    const result = await setupOrg(db, "user-1", { name: "", website: "" });
    expect(result.ok).toBe(false);
    expect(await db.listOrgs()).toEqual([]);
  });

  it("makes one organisation when setup is submitted twice at once", async () => {
    const db = await control();
    const fields = { name: "Sample Co", website: "sample.example" };
    const [a, b] = await Promise.all([setupOrg(db, "user-1", fields), setupOrg(db, "user-1", fields)]);
    expect(a).toEqual(b);
    await setupOrg(db, "user-1", { name: "Other", website: "other.example" });
    expect((await db.listOrgs()).map((o) => o.name)).toEqual(["Sample Co"]);
  });

  it("keeps each user's organisation separate", async () => {
    const db = await control();
    await setupOrg(db, "user-1", { name: "One", website: "one.example" });
    await setupOrg(db, "user-2", { name: "Two", website: "two.example" });
    expect((await currentOrg(db, "user-1"))?.name).toBe("One");
    expect((await currentOrg(db, "user-2"))?.name).toBe("Two");
  });
});

describe("signUpWebsite", () => {
  it("is the website given on the beta form, else a work email's domain, else nothing", async () => {
    const beta = betaStore((await control()).client);
    await beta.join("rep@sample.example", "https://Sample.example/");
    await beta.join("none@sample.example");
    expect(await signUpWebsite(beta, "rep@sample.example")).toBe("sample.example");
    expect(await signUpWebsite(beta, "none@Sample.example")).toBe("sample.example");
    expect(await signUpWebsite(beta, "stranger@gmail.com")).toBe("");
  });
});

describe("addPlaybooks", () => {
  it("adds each picked industry once and ignores unknown ones", async () => {
    const db = await control();
    const org = await db.createOrg({ name: "Sample Co", website: "sample.example" });
    const lib = orgLibrary(await db.openOrgDb(org.id));
    await addPlaybooks(lib, ["roofing", "roofing", "made-up"]);
    await addPlaybooks(lib, ["roofing", "hvac"]);
    expect((await lib.playbooks()).map((p) => p.templateId).sort()).toEqual(["hvac", "roofing"]);
  });
});
