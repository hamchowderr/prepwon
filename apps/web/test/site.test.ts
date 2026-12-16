import { describe, expect, it } from "vitest";
import { FOOTER_COLUMNS, MAIN_NAV, isCurrent } from "@/lib/site";

describe("isCurrent", () => {
  it("matches the page path and ignores a fragment", () => {
    expect(isCurrent("/integrations", "/integrations")).toBe(true);
    expect(isCurrent("/who-its-for#teams", "/who-its-for")).toBe(true);
  });

  it("does not match a different page or a bare fragment", () => {
    expect(isCurrent("/integrations", "/product")).toBe(false);
    expect(isCurrent("#contact", "/")).toBe(false);
  });
});

describe("site links", () => {
  it("lists the four main pages in the header", () => {
    expect(MAIN_NAV.map((l) => l.href)).toEqual(["/product", "/who-its-for", "/integrations"]);
  });

  it("has the Product, Who It's For and Legal footer columns", () => {
    expect(FOOTER_COLUMNS.map((c) => c.title)).toEqual(["Product", "Who It's For", "Legal"]);
    expect(FOOTER_COLUMNS.at(-1)!.links.map((l) => l.label)).toEqual(["Privacy", "Terms"]);
  });

  it("marks only off-site links as external", () => {
    for (const link of FOOTER_COLUMNS.flatMap((c) => c.links)) {
      expect(Boolean(link.external)).toBe(/^https?:\/\//.test(link.href));
    }
  });
});
