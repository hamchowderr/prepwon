import { describe, expect, it } from "vitest";
import { matches } from "@/app/app/(main)/report/report-list";

const row = { name: "Ridge Roofing Co", email: "owner@ridgeroofing.example", industry: "Roofing" };

describe("matches", () => {
  it("finds a report by company, email or industry, ignoring case and spaces", () => {
    expect(matches(row, "  ridge ")).toBe(true);
    expect(matches(row, "OWNER@")).toBe(true);
    expect(matches({ ...row, name: "Acme", email: "a@acme.example" }, "roofing")).toBe(true);
    expect(matches(row, "plumbing")).toBe(false);
    expect(matches({ ...row, industry: null }, "null")).toBe(false);
  });

  it("keeps every report when nothing is typed", () => {
    expect(matches(row, " ")).toBe(true);
  });
});
