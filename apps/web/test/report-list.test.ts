import { describe, expect, it } from "vitest";
import { filtersFor, matches, type ReportRow } from "@/app/app/(main)/report/report-list";

const row = (over: Partial<ReportRow> = {}): ReportRow => ({
  bookingId: "bk1",
  name: "Ridge Roofing Co",
  email: "owner@ridgeroofing.example",
  startsAt: null,
  status: "ready",
  problems: 2,
  ...over,
});

describe("matches", () => {
  it("finds a report by company or email, ignoring case and spaces", () => {
    expect(matches(row(), "  ridge ", "all")).toBe(true);
    expect(matches(row(), "RIDGEROOFING.example", "all")).toBe(true);
    expect(matches(row(), "plumbing", "all")).toBe(false);
    expect(matches(row(), "", "all")).toBe(true);
  });

  it("keeps only the chosen status unless All is picked", () => {
    expect(matches(row(), "", "ready")).toBe(true);
    expect(matches(row(), "", "researching")).toBe(false);
    expect(matches(row({ status: "incomplete" }), "", "incomplete")).toBe(true);
    expect(matches(row({ status: "cancelled" }), "", "all")).toBe(true);
    expect(matches(row({ status: "cancelled" }), "", "ready")).toBe(false);
  });

  it("needs both the text and the status to match", () => {
    expect(matches(row(), "ridge", "researching")).toBe(false);
    expect(matches(row({ status: "researching" }), "ridge", "researching")).toBe(true);
  });
});

describe("filtersFor", () => {
  it("shows no filter when every report has the same status", () => {
    expect(filtersFor([])).toEqual([]);
    expect(filtersFor([row(), row({ bookingId: "bk2" })])).toEqual([]);
  });

  it("shows All and only the statuses some report has", () => {
    expect(filtersFor([row(), row({ status: "researching" }), row({ status: "none" })]).map((f) => f.label)).toEqual(["All", "Ready", "Being Written"]);
  });
});
