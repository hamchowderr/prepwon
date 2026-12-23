import { describe, expect, it } from "vitest";
import { pageOf } from "@/lib/paging";

const rows = Array.from({ length: 12 }, (_, i) => i + 1);

describe("a list in pages", () => {
  it("gives five rows at a time, and what is left on the last page", () => {
    expect(pageOf(rows, undefined)).toEqual({ rows: [1, 2, 3, 4, 5], page: 1, pages: 3, from: 1, to: 5, total: 12 });
    expect(pageOf(rows, "3")).toEqual({ rows: [11, 12], page: 3, pages: 3, from: 11, to: 12, total: 12 });
    expect(pageOf(rows.slice(0, 5), "1").pages).toBe(1);
  });

  it("goes to the nearest page when the address asks for one there is not", () => {
    expect(["0", "-4", "x", "1.9"].map((p) => pageOf(rows, p).page)).toEqual([1, 1, 1, 1]);
    expect(pageOf(rows, "99").page).toBe(3);
    expect(pageOf([], "2")).toMatchObject({ rows: [], page: 1, pages: 1 });
  });
});
