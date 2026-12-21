import { describe, expect, it } from "vitest";
import { normalizeEmail, normalizeWebsite } from "@/lib/sign-in";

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
