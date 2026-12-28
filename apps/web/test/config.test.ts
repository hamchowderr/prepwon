import { describe, expect, it } from "vitest";
import { isLoopback, readConfig } from "@/lib/server/config";

const SECRET = "x".repeat(40);

describe("readConfig", () => {
  it("uses local defaults in development", () => {
    const config = readConfig({ NODE_ENV: "development" });
    expect(config).toMatchObject({
      controlDbUrl: "file:./data/control.db",
      baseURL: "http://localhost:3000",
      production: false,
    });
    expect(config.authSecret.length).toBeGreaterThanOrEqual(32);
  });

  it("reads the database and public URL from the environment", () => {
    const config = readConfig({
      NODE_ENV: "production",
      BETTER_AUTH_SECRET: SECRET,
      PUBLIC_URL: "https://app.example.com/",
      PREPWON_CONTROL_DB_URL: "file:/data/control.db",
    });
    expect(config).toMatchObject({
      controlDbUrl: "file:/data/control.db",
      baseURL: "https://app.example.com",
      authSecret: SECRET,
      production: true,
    });
  });

  it("keeps sign-up to the beta waitlist unless told open, and reads the admins", () => {
    expect(readConfig({})).toMatchObject({ signUps: "waitlist", adminEmails: new Set() });
    expect(readConfig({ PREPWON_SIGN_UPS: "open", PREPWON_ADMIN_EMAILS: "Boss@Example.com, b@example.com" })).toMatchObject({
      signUps: "open",
      adminEmails: new Set(["boss@example.com", "b@example.com"]),
    });
  });

  it("points share links at prepwon.com unless PREPWON_SITE_URL says otherwise", () => {
    expect(readConfig({}).siteURL).toBe("https://prepwon.com");
    expect(readConfig({ PREPWON_SITE_URL: "https://site.example.com/" }).siteURL).toBe("https://site.example.com");
  });

  it("reads the sign-in code limit, ignoring anything but a whole number above zero", () => {
    expect(readConfig({ PREPWON_CODES_PER_HOUR: "50" }).codesPerHour).toBe(50);
    for (const bad of [undefined, "", "0", "-1", "many"]) expect(readConfig({ PREPWON_CODES_PER_HOUR: bad }).codesPerHour).toBeUndefined();
  });

  it("prefers BETTER_AUTH_URL over PUBLIC_URL", () => {
    const config = readConfig({ BETTER_AUTH_URL: "https://a.example.com", PUBLIC_URL: "https://b.example.com" });
    expect(config.baseURL).toBe("https://a.example.com");
  });

  it("refuses production without a secret or a public URL", () => {
    expect(() => readConfig({ NODE_ENV: "production", PUBLIC_URL: "https://app.example.com" })).toThrow(/BETTER_AUTH_SECRET/);
    expect(() => readConfig({ NODE_ENV: "production", BETTER_AUTH_SECRET: SECRET })).toThrow(/PUBLIC_URL/);
  });
});

describe("isLoopback", () => {
  it("knows this machine's addresses", () => {
    expect(isLoopback("http://127.0.0.1:4000")).toBe(true);
    expect(isLoopback("http://localhost:3000")).toBe(true);
    expect(isLoopback("http://[::1]:3000")).toBe(true);
    expect(isLoopback("https://app.example.com")).toBe(false);
    expect(isLoopback("not a url")).toBe(false);
  });
});
