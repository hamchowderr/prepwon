import type { CallReview, PracticeReview } from "@prepwon/domain";
import { describe, expect, it } from "vitest";
import { callReviewRows } from "@/lib/call-review";

const said = { rep: "How many?", owner: "Ten." };
const review: CallReview = {
  repPercent: 40,
  problems: [
    { lever: "conv", text: "Calls go to voicemail.", question: "What happens to a missed call?", found: said },
    { lever: "sale", text: "Quotes are thin.", question: "What is in a quote?", found: null },
  ],
  numbers: [
    { lever: "leads", question: "How many enquiries a month?", found: said },
    { lever: "margin", question: "What is left of a sale?", found: null },
  ],
  nextStep: null,
};
const practice: PracticeReview = {
  repPercent: 50,
  problem: { ...review.problems[0]!, found: null },
  numbers: [{ lever: "leads", question: "", found: null }, { lever: "margin", question: "", found: said }],
  nextStep: said,
};

describe("the real call beside practice", () => {
  it("lists every problem, number and the next step with both results", () => {
    const rows = callReviewRows(review, practice);
    expect(rows.map((r) => [r.title, r.practiced, !!r.found])).toEqual([
      ["Problem · Conversion", false, true],
      // Practice played the other problem.
      ["Problem · Average Sale", null, false],
      ["Leads", false, true],
      [expect.any(String), true, false],
      ["Next Step", true, false],
    ]);
    expect(rows.every((r) => r.question)).toBe(true);
  });

  it("has no practice results when the call was never practiced", () => {
    expect(callReviewRows(review, null).every((r) => r.practiced === null)).toBe(true);
  });

  it("says whether a real example was asked for, and leaves the row out of reviews from before it was checked", () => {
    const row = (example?: { rep: string; owner: string } | null) => callReviewRows({ ...review, example }, null).find((r) => r.title === "A Real Example");
    expect(row()).toBeUndefined();
    expect(row(null)).toMatchObject({ found: null, question: expect.stringContaining("last time that happened") });
    const found = { rep: "When was the last time?", owner: "Last Tuesday." };
    expect(row(found)!.found).toEqual(found);
  });
});
