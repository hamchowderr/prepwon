import { existsSync } from "node:fs";
import { join } from "node:path";
import { signedInUser } from "@prepwon/auth";
import { afterEach, describe, expect, it } from "vitest";
import { type Services, startServices } from "@/lib/server/services";
import { tempDir } from "./helpers";

const started: Services[] = [];
afterEach(() => {
  for (const s of started.splice(0)) s.control.close();
});

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("startServices", () => {
  it("makes the data folder, migrates twice safely and signs a user in over HTTP", async () => {
    const dir = tempDir();
    const env = {
      NODE_ENV: "test",
      PREPWON_CONTROL_DB_URL: `file:${join(dir, "nested", "control.db")}`,
      PREPWON_DATA_DIR: join(dir, "orgs"),
      BETTER_AUTH_URL: "http://localhost:3000",
      PREPWON_SIGN_UPS: "open",
    };
    const codes: string[] = [];
    const send = async (_email: string, code: string) => {
      codes.push(code);
    };
    started.push(await startServices(env, send));
    const svc = await startServices(env, send);
    started.push(svc);
    expect(existsSync(join(dir, "nested", "control.db"))).toBe(true);

    const post = (path: string, body: unknown, cookie?: string) =>
      svc.auth.handler(
        new Request(`http://localhost:3000/api/auth${path}`, {
          method: "POST",
          headers: { "content-type": "application/json", origin: "http://localhost:3000", ...(cookie ? { cookie } : {}) },
          body: JSON.stringify(body),
        }),
      );

    expect((await post("/email-otp/send-verification-otp", { email: "rep@example.com", type: "sign-in" })).status).toBe(200);
    await tick();
    expect(codes).toHaveLength(1);
    expect((await post("/sign-in/email-otp", { email: "rep@example.com", otp: "000000" })).status).toBe(400);
    const res = await post("/sign-in/email-otp", { email: "rep@example.com", otp: codes[0] });
    expect(res.status).toBe(200);
    const cookie = res.headers.get("set-cookie")!.split(";")[0]!;
    expect((await signedInUser(svc.auth, new Headers({ cookie })))?.email).toBe("rep@example.com");
  });

  it("keeps sign-up to the waitlist by default: strangers get no code, admins and approved emails do", async () => {
    const dir = tempDir();
    const codes: string[] = [];
    const svc = await startServices(
      {
        NODE_ENV: "test",
        PREPWON_CONTROL_DB_URL: `file:${join(dir, "control.db")}`,
        PREPWON_DATA_DIR: join(dir, "orgs"),
        BETTER_AUTH_URL: "http://localhost:3000",
        PREPWON_ADMIN_EMAILS: "boss@example.com",
      },
      async (email) => {
        codes.push(email);
      },
    );
    started.push(svc);
    const ask = (email: string) =>
      svc.auth.handler(
        new Request("http://localhost:3000/api/auth/email-otp/send-verification-otp", {
          method: "POST",
          headers: { "content-type": "application/json", origin: "http://localhost:3000" },
          body: JSON.stringify({ email, type: "sign-in" }),
        }),
      );
    const refused = await ask("stranger@example.com");
    expect(refused.status).toBe(403);
    expect(await refused.json()).toMatchObject({ code: "BETA_WAITLIST" });
    expect((await ask("boss@example.com")).status).toBe(200);
    await svc.beta.join("rep@example.com", "rep.example");
    await svc.beta.approve("rep@example.com", "boss@example.com");
    expect((await ask("rep@example.com")).status).toBe(200);
    await tick();
    expect(codes).toEqual(["boss@example.com", "rep@example.com"]);
  });

  it("fails clearly in production with no sign-in email", async () => {
    const dir = tempDir();
    await expect(
      startServices({
        NODE_ENV: "production",
        BETTER_AUTH_SECRET: "s".repeat(40),
        PUBLIC_URL: "https://app.example.com",
        PREPWON_CONTROL_DB_URL: `file:${join(dir, "control.db")}`,
      }),
    ).rejects.toThrow(/TOSEND_API_KEY/);
  });
});
