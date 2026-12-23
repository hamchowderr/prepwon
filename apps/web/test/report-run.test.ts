import { describe, expect, it } from "vitest";
import { runState } from "@/lib/report-run";

describe("runState", () => {
  it("marks what is done, what is running and what is left", () => {
    expect(runState("rankings").map((s) => s.state)).toEqual(["done", "done", "now", "next"]);
    expect(runState("problems").map((s) => s.state)).toEqual(["done", "done", "done", "now"]);
  });

  it("starts at the first step when none was saved yet", () => {
    expect(runState(null).map((s) => s.state)).toEqual(["now", "next", "next", "next"]);
  });
});
