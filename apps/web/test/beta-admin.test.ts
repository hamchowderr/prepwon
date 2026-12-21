import { join } from "node:path";
import type { MailMessage } from "@prepwon/auth";
import { afterEach, describe, expect, it } from "vitest";
import { approveSignup, declineSignup, isAdmin, waitlistView } from "@/lib/server/beta-admin";
import { type Services, startServices } from "@/lib/server/services";
import { tempDir } from "./helpers";

const started: Services[] = [];
afterEach(() => {
  for (const s of started.splice(0)) s.control.close();
});

async function setup(failMail = false) {
  const dir = tempDir();
  const sent: { to: string; message: MailMessage }[] = [];
  const svc = await startServices(
    {
      NODE_ENV: "test",
      PREPWON_CONTROL_DB_URL: `file:${join(dir, "control.db")}`,
      PREPWON_DATA_DIR: join(dir, "orgs"),
      BETTER_AUTH_URL: "http://localhost:3000",
      PREPWON_ADMIN_EMAILS: "boss@prepwon.example",
    },
    async () => {},
    async (to, message) => {
      if (failMail) throw new Error("mail down");
      sent.push({ to, message });
    },
  );
  started.push(svc);
  const deps = { beta: svc.beta, sendMail: svc.sendMail, baseURL: "https://app.example.com", adminEmails: svc.config.adminEmails };
  return { svc, deps, sent };
}

describe("beta waitlist admin", () => {
  it("knows admins by email, any case", () => {
    expect(isAdmin(new Set(["boss@prepwon.example"]), " Boss@Prepwon.example ")).toBe(true);
    expect(isAdmin(new Set(["boss@prepwon.example"]), "rep@prepwon.example")).toBe(false);
  });

  it("approves someone waiting and emails them a sign-in link with their email", async () => {
    const { svc, deps, sent } = await setup();
    await svc.beta.join("rep@agency.example", "agency.example");
    const result = await approveSignup(deps, "Boss@prepwon.example", "rep@agency.example");
    expect(result).toEqual({ ok: true, message: "rep@agency.example can sign in now. We emailed them the link." });
    expect(sent).toHaveLength(1);
    expect(sent[0]!.to).toBe("rep@agency.example");
    expect(sent[0]!.message.text).toContain("https://app.example.com/sign-in?email=rep%40agency.example");
    expect(await svc.beta.get("rep@agency.example")).toMatchObject({ status: "approved", decidedBy: "boss@prepwon.example" });
    expect(await svc.beta.canSignIn("rep@agency.example")).toBe(true);
  });

  it("lets someone in who never joined, when asked to add them", async () => {
    const { svc, deps } = await setup();
    expect(await approveSignup(deps, "boss@prepwon.example", "new@agency.example")).toMatchObject({ ok: false, error: expect.stringMatching(/not on the waitlist/) });
    expect((await approveSignup(deps, "boss@prepwon.example", "new@agency.example", true)).ok).toBe(true);
    expect((await svc.beta.get("new@agency.example"))?.status).toBe("approved");
  });

  it("keeps the approval when the email fails, and gives the link to send by hand", async () => {
    const { svc, deps } = await setup(true);
    await svc.beta.join("rep@agency.example");
    const result = await approveSignup(deps, "boss@prepwon.example", "rep@agency.example");
    expect(result).toMatchObject({ ok: true, message: expect.stringMatching(/did not send.*sign-in\?email=rep%40agency\.example/) });
    expect((await svc.beta.get("rep@agency.example"))?.status).toBe("approved");
  });

  it("declines without an email, and groups the list by status", async () => {
    const { svc, deps, sent } = await setup();
    await svc.beta.join("a@agency.example");
    await svc.beta.join("b@agency.example");
    await svc.beta.join("c@agency.example");
    await approveSignup(deps, "boss@prepwon.example", "a@agency.example");
    expect((await declineSignup(deps, "boss@prepwon.example", "b@agency.example")).ok).toBe(true);
    expect(sent.map((s) => s.to)).toEqual(["a@agency.example"]);
    const view = await waitlistView(svc.beta);
    expect(view.waiting.map((s) => s.email)).toEqual(["c@agency.example"]);
    expect(view.approved.map((s) => s.email)).toEqual(["a@agency.example"]);
    expect(view.declined.map((s) => s.email)).toEqual(["b@agency.example"]);
  });

  it("refuses anyone who is not an admin, changing nothing", async () => {
    const { svc, deps, sent } = await setup();
    await svc.beta.join("rep@agency.example");
    expect(await approveSignup(deps, "rep@agency.example", "rep@agency.example")).toEqual({ ok: false, error: "Only a prepwon admin can change the waitlist." });
    expect((await declineSignup(deps, "rep@agency.example", "rep@agency.example")).ok).toBe(false);
    expect((await svc.beta.get("rep@agency.example"))?.status).toBe("waiting");
    expect(sent).toHaveLength(0);
  });
});
