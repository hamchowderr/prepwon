import { describe, expect, it } from "vitest";
import { columns, squares } from "../src/components/plan/capacity";
import { fromAudit, standingNote } from "../src/components/plan/compare";

describe("the picture of their room", () => {
  it("draws one square each and spreads the empty ones", () => {
    const { each, total, open } = squares({ room: 20, empty: 6 });
    expect([each, total]).toEqual([1, 20]);
    expect(new Set(open).size).toBe(6);
    expect(Math.max(...open)).toBeLessThan(20);
  });
  it("draws one square for several when there are too many to read", () => {
    const { each, total, open } = squares({ room: 450, empty: 3 });
    expect(each).toBe(5);
    expect(total).toBe(90);
    expect(open).toHaveLength(1);
  });
  it("outlines nothing when nothing is empty, and never more than there is", () => {
    expect(squares({ room: 8, empty: 0 }).open).toEqual([]);
    expect(squares({ room: 8, empty: 8 }).open).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
  });
  it("ends in a full row when it can", () => {
    expect([20, 24, 40, 100, 23].map(columns)).toEqual([5, 6, 8, 10, 10]);
  });
});

it("says what their place means without scolding", () => {
  expect(standingNote({ standing: "ahead", top: 0.9 })).toMatch(/not where we start/);
  expect(standingNote({ standing: "usual", top: null })).toBe("You are about where most are.");
  expect(standingNote({ standing: "behind", top: 0.9 })).toMatch(/ground to gain.*top tenth/);
});

it("links an audit's comparison to its source, and calls Google's number good, not usual", () => {
  const speed = { id: "site_speed", name: "", unit: "seconds", theirs: 5.2, usual: 2.5, better: "lower", standing: "behind", who: "Google’s guide to page speed", source: "https://web.dev/articles/lcp" } as const;
  expect(fromAudit(speed)).toMatchObject({ mark: "Good", note: "Slower than what Google counts as good.", from: "Good: Google’s guide to page speed", source: speed.source });
  expect(fromAudit({ ...speed, unit: "share", theirs: 0.4, usual: 0.55, better: "higher", who: "Dental Practice" })).toMatchObject({ mark: "Usual", note: "Most do better here, so there is ground to gain." });
});
