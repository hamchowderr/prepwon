import { describe, expect, it } from "vitest";
import { FOOTER_COLUMNS, MAIN_NAV, SITE_URL, START_HREF } from "@/lib/site";

describe("site links", () => {
  it("opens the website's pages from the header", () => {
    expect(MAIN_NAV.map((l) => l.href)).toEqual(["product", "who-its-for", "integrations"].map((p) => `${SITE_URL}/${p}`));
    expect(START_HREF).toBe(`${SITE_URL}/start`);
  });

  it("has the Product, Who It's For and Legal footer columns", () => {
    expect(FOOTER_COLUMNS.map((c) => c.title)).toEqual(["Product", "Who It's For", "Legal"]);
    expect(FOOTER_COLUMNS.at(-1)!.links.map((l) => l.label)).toEqual(["Privacy", "Terms"]);
  });

  it("sends every footer link to a full address, since the pages are not in the app", () => {
    for (const link of FOOTER_COLUMNS.flatMap((c) => c.links)) expect(link.href).toMatch(/^https:\/\//);
  });
});
