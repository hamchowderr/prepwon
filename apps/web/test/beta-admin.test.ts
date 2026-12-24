import { join } from "node:path";
import type { MailMessage } from "@prepwon/auth";
import { afterEach, describe, expect, it } from "vitest";
import { answersLine, approveSignup, declineSignup, isAdmin, letInNext, waitlistView } from "@/lib/server/beta-admin";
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
  it("has the company's website read on approval, and approves even when that fails", async () => {
    const { svc, deps } = await setup();
    await svc.beta.join("rep@agency.example", "https://Other.example/");
    await svc.beta.join("two@agency.example");
    await svc.beta.join("me@gmail.com");
    const read: string[] = [];
    const research = async (website: string) => {
      read.push(website);
      throw new Error("down");
    };
    for (const email of ["rep@agency.example", "two@agency.example", "me@gmail.com"]) expect((await approveSignup({ ...deps, research }, "boss@prepwon.example", email)).ok).toBe(true);
    expect(read).toEqual(["other.example", "agency.example"]);
  });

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
    expect(view.waiting.map((p) => [p.signup.email, p.place])).toEqual([["c@agency.example", 1]]);
    expect(view.approved.map((s) => s.email)).toEqual(["a@agency.example"]);
    expect(view.declined.map((s) => s.email)).toEqual(["b@agency.example"]);
  });

  it("shows each person's beta form answers as one line, and nothing for people who gave none", async () => {
    const { svc } = await setup();
    await svc.beta.join("a@agency.example", null, null, { builds: "automation-ai-agency", calls: "1-5", crm: "none" });
    await svc.beta.join("b@agency.example");
    const view = await waitlistView(svc.beta);
    expect(view.answers).toEqual({ "a@agency.example": "Automation & AI Agency · 1–5 Calls a Month · No CRM" });
    expect(answersLine({ builds: null, calls: "21+", crm: "salesforce" })).toBe("21+ Calls a Month · Salesforce");
  });

  it("refuses anyone who is not an admin, changing nothing", async () => {
    const { svc, deps, sent } = await setup();
    await svc.beta.join("rep@agency.example");
    expect(await approveSignup(deps, "rep@agency.example", "rep@agency.example")).toEqual({ ok: false, error: "Only a prepwon admin can change the waitlist." });
    expect((await declineSignup(deps, "rep@agency.example", "rep@agency.example")).ok).toBe(false);
    expect((await letInNext(deps, "rep@agency.example")).ok).toBe(false);
    expect((await svc.beta.get("rep@agency.example"))?.status).toBe("waiting");
    expect(sent).toHaveLength(0);
  });

  it("lets in the next 10 by place in line and emails each of them", async () => {
    const { svc, deps, sent } = await setup();
    // Joins a millisecond apart, so join order is not left to a tie.
    const join = async (email: string, ref?: string) => {
      await new Promise((r) => setTimeout(r, 2));
      return svc.beta.join(email, null, ref);
    };
    for (let i = 1; i <= 12; i++) await join(`p${String(i).padStart(2, "0")}@agency.example`);
    // p12 brings two friends, which moves it up 10 places, to 2nd.
    const code = (await svc.beta.get("p12@agency.example"))!.referralCode!;
    await join("f1@agency.example", code);
    await join("f2@agency.example", code);
    expect((await svc.beta.placeOf("p12@agency.example"))?.place).toBe(2);

    expect(await letInNext(deps, "boss@prepwon.example")).toEqual({ ok: true, message: "Let in 10 people. We emailed each of them the link." });
    const lettedIn = sent.map((s) => s.to);
    expect(lettedIn).toHaveLength(10);
    expect(lettedIn.slice(0, 2)).toEqual(["p01@agency.example", "p12@agency.example"]);
    expect(lettedIn).not.toContain("p10@agency.example");
    expect((await svc.beta.queue()).map((p) => p.signup.email)).toEqual(["p10@agency.example", "p11@agency.example", "f1@agency.example", "f2@agency.example"]);
  });

  it("lets in fewer when fewer wait, and says when nobody does", async () => {
    const { svc, deps, sent } = await setup(true);
    await svc.beta.join("only@agency.example");
    expect(await letInNext(deps, "boss@prepwon.example")).toMatchObject({ ok: true, message: expect.stringMatching(/^Let in 1 person\. These emails did not send.*sign-in\?email=only%40agency\.example/) });
    expect(sent).toHaveLength(0);
    expect(await letInNext(deps, "boss@prepwon.example")).toEqual({ ok: false, error: "Nobody is waiting." });
  });
});
