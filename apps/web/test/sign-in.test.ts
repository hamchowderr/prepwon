import { describe, expect, it } from "vitest";
import { normalizeEmail, normalizeWebsite, signInHref, validateStart } from "@/lib/sign-in";

describe("normalizeWebsite", () => {
  it("drops the scheme and trailing slashes and lower-cases the host", () => {
    expect(normalizeWebsite("  https://Acme.COM/ ")).toBe("acme.com");
    expect(normalizeWebsite("http://www.Acme.com//")).toBe("www.acme.com");
  });

  it("keeps the case of a path", () => {
    expect(normalizeWebsite("HTTPS://Acme.com/About/Us")).toBe("acme.com/About/Us");
  });

  it("returns an empty string for blank input", () => {
    expect(normalizeWebsite("   ")).toBe("");
  });
});

describe("normalizeEmail", () => {
  it("trims and lower-cases", () => {
    expect(normalizeEmail("  Rep@Acme.COM ")).toBe("rep@acme.com");
  });
});

describe("validateStart", () => {
  it("accepts a website and work email", () => {
    expect(validateStart({ website: "https://acme.com", email: "rep@acme.com" })).toEqual({});
  });

  it("asks for both fields when empty", () => {
    const errors = validateStart({ website: "", email: " " });
    expect(errors.website).toMatch(/Enter your company's website/);
    expect(errors.email).toMatch(/Enter your work email/);
  });

  it("rejects a website with no dot and an email with no domain", () => {
    const errors = validateStart({ website: "acme", email: "rep@acme" });
    expect(errors.website).toMatch(/doesn't look like a website/);
    expect(errors.email).toMatch(/doesn't look like an email/);
  });

  it("checks only the website when the form does not ask for an email", () => {
    expect(validateStart({ website: "acme.com", email: "" }, { email: false })).toEqual({});
    expect(validateStart({ website: "", email: "" }, { email: false })).toEqual({
      website: "Enter your company's website, like yourcompany.com.",
    });
  });
});

describe("signInHref", () => {
  it("builds /sign-in with normalized, encoded email and website", () => {
    const href = signInHref({ email: " Rep+Calls@Acme.com ", website: "https://Acme.com/" });
    expect(href).toBe("/sign-in?email=rep%2Bcalls%40acme.com&website=acme.com");
    const params = new URL(href, "http://x").searchParams;
    expect(params.get("email")).toBe("rep+calls@acme.com");
    expect(params.get("website")).toBe("acme.com");
  });

  it("leaves the email out when none was given", () => {
    expect(signInHref({ email: " ", website: "https://Acme.com/" })).toBe("/sign-in?website=acme.com");
  });
});
