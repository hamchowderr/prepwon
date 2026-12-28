import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { factGroups } from "@/lib/fact-groups";

const fact = (field: string) => ({ field, label: field, value: "x", source: null, quote: null });

describe("factGroups", () => {
  it("puts each fact in its category, in the same order for every report", () => {
    const groups = factGroups({ facts: ["tools_used", "review_themes", "rating", "site_speed", "google_ads", "services", "company_description"].map(fact), notFound: [] });
    expect(groups.map((g) => [g.title, g.facts.map((f) => f.field)])).toEqual([
      ["The Company", ["services"]],
      ["Getting Found", ["google_ads"]],
      ["Website And Booking", ["site_speed"]],
      ["Reviews", ["rating", "review_themes"]],
      ["Tools And Follow-Up", ["tools_used"]],
    ]);
  });

  it("lists what was not found in its own category", () => {
    const open = { question: "?", checked: null };
    const groups = factGroups({ facts: [], notFound: ["Reply Speed", "Hiring"], openQuestions: [{ field: "reply_speed", label: "Reply Speed", ...open }, { field: "hiring", label: "Hiring", ...open }] });
    expect(groups.map((g) => [g.id, g.missing])).toEqual([["company", ["Hiring"]], ["tools", ["Reply Speed"]]]);
  });

  it("keeps what an older report calls by another name", () => {
    expect(factGroups({ facts: [fact("team_size")], notFound: ["Team Size"] })).toMatchObject([{ id: "company", missing: ["Team Size"], facts: [{ field: "team_size" }] }]);
    expect(factGroups({ facts: [], notFound: [] })).toEqual([]);
  });
});

it("has a category for every field the server researches", () => {
  // Read as text: importing the plan loads the whole research package.
  const plan = readFileSync(new URL("../../server/src/report/plan.ts", import.meta.url), "utf8");
  const fields = [...plan.matchAll(/^    name: '(\w+)'/gm)].map((m) => m[1]!).filter((n) => n !== "company_description" && n !== "industry" && n !== "industry_problems");
  expect(fields.length).toBeGreaterThan(15);
  // An unknown field falls in with the company, so ask with a company field's own list.
  const company = factGroups({ facts: fields.map(fact), notFound: [] }).find((g) => g.id === "company")!;
  expect(company.facts.map((f) => f.field)).toEqual(["services", "target_customers", "location", "years_in_business", "hiring"]);
});
