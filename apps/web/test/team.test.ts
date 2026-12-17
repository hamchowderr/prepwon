import { join } from "node:path";
import type { MailMessage } from "@prepwon/auth";
import type { UserOrg } from "@prepwon/db";
import { afterEach, describe, expect, it } from "vitest";
import { fileMailSender } from "@/lib/server/mailer";
import { type Services, startServices } from "@/lib/server/services";
import { changeRole, inviteTeammate, orgsForSignedIn, removeMember, revokeInvite, teamView } from "@/lib/server/team";
import { pickOrg } from "@/lib/server/setup";
import { readFileSync } from "node:fs";
import { tempDir } from "./helpers";

const started: Services[] = [];
afterEach(() => {
  for (const s of started.splice(0)) s.control.close();
});

async function setup() {
  const dir = tempDir();
  const sent: { to: string; message: MailMessage }[] = [];
  const svc = await startServices(
    { NODE_ENV: "test", PREPWON_CONTROL_DB_URL: `file:${join(dir, "control.db")}`, PREPWON_DATA_DIR: join(dir, "orgs"), BETTER_AUTH_URL: "http://localhost:3000" },
    async () => {},
    async (to, message) => {
      sent.push({ to, message });
    },
  );
  started.push(svc);
  const addUser = async (id: string, email: string, name = "") => {
    const at = new Date().toISOString();
    await svc.control.client.execute({
      sql: "INSERT INTO auth_user (id, name, email, emailVerified, createdAt, updatedAt) VALUES (?, ?, ?, 1, ?, ?)",
      args: [id, name, email, at, at],
    });
    return { id, email, name };
  };
  const owner = await addUser("u-owner", "owner@agency.example", "Olive Owner");
  const org = await svc.control.createOrg({ name: "Acme Automation", website: "acme.example" });
  await svc.control.addMember(org.id, owner.id, "owner");
  const asOwner: UserOrg = { ...org, role: "owner" };
  const deps = { control: svc.control, sendMail: svc.sendMail, baseURL: "https://app.example.com" };
  return { svc, sent, addUser, owner, org, asOwner, deps };
}

describe("team", () => {
  it("an owner invites by email; signing in with that email joins as the invited role", async () => {
    const { svc, sent, addUser, owner, org, asOwner, deps } = await setup();
    expect(await inviteTeammate(deps, asOwner, owner, " Sam@Agency.example ", "member")).toEqual({ ok: true, message: "Invite sent to sam@agency.example." });
    expect(sent).toHaveLength(1);
    expect(sent[0]!.to).toBe("sam@agency.example");
    expect(sent[0]!.message.subject).toBe("Olive Owner invited you to Acme Automation on Prepwon");
    expect(sent[0]!.message.text).toContain("https://app.example.com/sign-in?email=sam%40agency.example");
    expect((await teamView(svc.control, org.id)).invites.map((i) => i.email)).toEqual(["sam@agency.example"]);

    const sam = await addUser("u-sam", "sam@agency.example");
    const { orgs, org: open } = await orgsForSignedIn(svc.control, sam);
    expect(orgs.map((o) => [o.id, o.role])).toEqual([[org.id, "member"]]);
    expect(open?.id).toBe(org.id);
    const view = await teamView(svc.control, org.id);
    expect(view.invites).toEqual([]);
    expect(view.members.map((m) => [m.email, m.role])).toEqual([
      ["owner@agency.example", "owner"],
      ["sam@agency.example", "member"],
    ]);
  });

  it("a member cannot invite, change roles, remove people or cancel invites", async () => {
    const { svc, sent, addUser, owner, org, deps } = await setup();
    const sam = await addUser("u-sam", "sam@agency.example");
    await svc.control.addMember(org.id, sam.id, "member");
    const asMember: UserOrg = { ...org, role: "member" };
    const refused = { ok: false, error: "Only an owner can change the team." };
    expect(await inviteTeammate(deps, asMember, sam, "kim@agency.example", "owner")).toEqual(refused);
    expect(await changeRole(svc.control, asMember, sam.id, "owner")).toEqual(refused);
    expect(await removeMember(svc.control, asMember, owner.id)).toEqual(refused);
    expect(await revokeInvite(svc.control, asMember, "any")).toEqual(refused);
    expect(sent).toEqual([]);
    expect((await teamView(svc.control, org.id)).members.map((m) => m.role)).toEqual(["owner", "member"]);
  });

  it("owners change roles and remove people, but the last owner stays", async () => {
    const { svc, addUser, owner, org, asOwner, deps } = await setup();
    const sam = await addUser("u-sam", "sam@agency.example");
    await svc.control.addMember(org.id, sam.id, "member");
    expect(await changeRole(svc.control, asOwner, owner.id, "member")).toEqual({ ok: false, error: "Your company needs at least one owner." });
    expect(await removeMember(svc.control, asOwner, owner.id)).toEqual({ ok: false, error: "Your company needs at least one owner." });
    expect(await changeRole(svc.control, asOwner, sam.id, "owner")).toEqual({ ok: true });
    expect(await changeRole(svc.control, asOwner, sam.id, "boss")).toEqual({ ok: false, error: "Pick Owner or Member." });
    expect(await inviteTeammate(deps, asOwner, owner, "sam@agency.example", "member")).toEqual({ ok: false, error: "sam@agency.example is already on your team." });
    expect(await removeMember(svc.control, asOwner, sam.id)).toEqual({ ok: true });
    expect((await teamView(svc.control, org.id)).members.map((m) => m.email)).toEqual(["owner@agency.example"]);
  });

  it("a cancelled invite no longer joins anyone", async () => {
    const { svc, addUser, owner, org, asOwner, deps } = await setup();
    await inviteTeammate(deps, asOwner, owner, "kim@agency.example", "member");
    const [invite] = (await teamView(svc.control, org.id)).invites;
    expect(await revokeInvite(svc.control, asOwner, invite!.id)).toEqual({ ok: true });
    const kim = await addUser("u-kim", "kim@agency.example");
    expect((await orgsForSignedIn(svc.control, kim)).org).toBeNull();
  });

  it("opens the company the person switched to, else their first", async () => {
    const a = { id: "a", role: "owner" } as UserOrg;
    const b = { id: "b", role: "member" } as UserOrg;
    expect(pickOrg([a, b], "b")).toBe(b);
    expect(pickOrg([a, b], "gone")).toBe(a);
    expect(pickOrg([a, b], null)).toBe(a);
    expect(pickOrg([], "b")).toBeNull();
  });

  it("writes invites to the test mailbox file without a code", async () => {
    const path = join(tempDir(), "mailbox.jsonl");
    await fileMailSender(path)("sam@agency.example", { subject: "S", html: "<p>H</p>", text: "T" });
    const line = JSON.parse(readFileSync(path, "utf8").trim()) as Record<string, unknown>;
    expect(line).toMatchObject({ email: "sam@agency.example", subject: "S", text: "T" });
    expect(line.code).toBeUndefined();
  });
});
