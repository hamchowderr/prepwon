import { describe, expect, it } from "vitest";
import { afterSignInPath, appPage, isEmail, isWaitlistRefusal, joinWaitlist, signInErrorMessage, signInPath } from "@/lib/sign-in-flow";

describe("afterSignInPath", () => {
  it("opens setup with the website from /start, else the app", () => {
    expect(afterSignInPath("sample.example")).toBe("/app/setup?website=sample.example");
    expect(afterSignInPath("")).toBe("/app");
  });

  it("opens the app page someone asked for, unless they came to set up", () => {
    expect(afterSignInPath("", "/app/connections?open=hubspot")).toBe("/app/connections?open=hubspot");
    expect(afterSignInPath("sample.example", "/app/calls")).toBe("/app/setup?website=sample.example");
    expect(afterSignInPath("", "https://evil.example/app/calls")).toBe("/app");
  });
});

describe("signInPath", () => {
  it("keeps the page a signed-out visitor asked for", () => {
    expect(signInPath("/app/connections?open=hubspot")).toBe("/sign-in?next=%2Fapp%2Fconnections%3Fopen%3Dhubspot");
    expect(signInPath("/app")).toBe("/sign-in");
  });

  it("keeps only the app's own pages, and no address that holds a one-time code", () => {
    expect(appPage("/app/report/r1")).toBe("/app/report/r1");
    for (const path of ["", "//evil.example/app/calls", "/\\evil.example", "/app/\\evil", "/application", "/app/../sign-in", "/app/setup", "/app/connections/verify?session=1", "/app/connections/fluentcrm?code=1"])
      expect(appPage(path)).toBe("");
  });
});

describe("isEmail", () => {
  it("needs a name, an @ and a domain with a dot", () => {
    expect(isEmail("rep@sample.example")).toBe(true);
    expect(isEmail("rep@sample")).toBe(false);
    expect(isEmail("")).toBe(false);
  });
});

describe("signInErrorMessage", () => {
  it("says what to do for each Better Auth code", () => {
    expect(signInErrorMessage({ code: "INVALID_OTP" })).toMatch(/isn't right/);
    expect(signInErrorMessage({ code: "OTP_EXPIRED" })).toMatch(/expired/);
    expect(signInErrorMessage({ code: "TOO_MANY_ATTEMPTS" })).toMatch(/Send a new code/);
    expect(signInErrorMessage({ code: "TOO_MANY_CODES", status: 429 })).toMatch(/several codes.*in an hour/);
    expect(signInErrorMessage({ code: "NOT_SET_UP" })).toMatch(/not set up/);
    expect(signInErrorMessage({ status: 429 })).toMatch(/Wait a minute/);
    expect(signInErrorMessage({ status: 500 })).toMatch(/Try again in a minute/);
  });
});

describe("the closed beta", () => {
  it("knows a waitlist refusal from other errors", () => {
    expect(isWaitlistRefusal({ code: "BETA_WAITLIST" })).toBe(true);
    expect(isWaitlistRefusal({ code: "INVALID_OTP" })).toBe(false);
    expect(isWaitlistRefusal(null)).toBe(false);
  });

  it("posts the email and website to /api/waitlist", async () => {
    const calls: [string, RequestInit | undefined][] = [];
    const fake = (async (url: string, init?: RequestInit) => {
      calls.push([url, init]);
      return Response.json({ ok: true });
    }) as typeof fetch;
    expect(await joinWaitlist("rep@sample.example", "sample.example", fake)).toEqual({ ok: true });
    expect(calls[0]![0]).toBe("/api/waitlist");
    expect(JSON.parse(String(calls[0]![1]!.body))).toEqual({ email: "rep@sample.example", website: "sample.example" });
  });

  it("sends a friend's share code and returns the place the server gives", async () => {
    let sent: unknown;
    const fake = (async (_url: string, init?: RequestInit) => {
      sent = JSON.parse(String(init!.body));
      return Response.json({ ok: true, place: 7, friends: 2, shareUrl: "https://prepwon.example/start?ref=abc23456" });
    }) as typeof fetch;
    expect(await joinWaitlist("rep@sample.example", "", fake, "abc23456")).toEqual({
      ok: true,
      place: 7,
      friends: 2,
      shareUrl: "https://prepwon.example/start?ref=abc23456",
    });
    expect(sent).toEqual({ email: "rep@sample.example", website: "", ref: "abc23456" });
  });

  it("sends the beta form's answers and leaves out empty ones", async () => {
    let sent: unknown;
    const fake = (async (_url: string, init?: RequestInit) => {
      sent = JSON.parse(String(init!.body));
      return Response.json({ ok: true });
    }) as typeof fetch;
    await joinWaitlist("rep@sample.example", "sample.example", fake, "", { builds: "solo-builder", calls: "", crm: "none" });
    expect(sent).toEqual({ email: "rep@sample.example", website: "sample.example", builds: "solo-builder", crm: "none" });
  });

  it("passes on the server's message, or says to try again", async () => {
    const refusing = (async () => Response.json({ error: "Enter an email address." }, { status: 400 })) as typeof fetch;
    expect(await joinWaitlist("x", "", refusing)).toEqual({ ok: false, error: "Enter an email address." });
    const down = (async () => {
      throw new Error("offline");
    }) as typeof fetch;
    expect(await joinWaitlist("rep@sample.example", "", down)).toMatchObject({ ok: false, error: expect.stringMatching(/Try again/) });
  });
});
