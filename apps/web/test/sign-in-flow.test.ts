import { describe, expect, it } from "vitest";
import { afterSignInPath, isEmail, signInErrorMessage } from "@/lib/sign-in-flow";

describe("afterSignInPath", () => {
  it("opens setup with the website from /start, else the app", () => {
    expect(afterSignInPath("sample.example")).toBe("/app/setup?website=sample.example");
    expect(afterSignInPath("")).toBe("/app");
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
    expect(signInErrorMessage({ code: "NOT_SET_UP" })).toMatch(/not set up/);
    expect(signInErrorMessage({ status: 429 })).toMatch(/Wait a minute/);
    expect(signInErrorMessage({ status: 500 })).toMatch(/Try again in a minute/);
  });
});
