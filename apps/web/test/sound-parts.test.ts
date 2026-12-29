import { describe, expect, it } from "vitest";
import { partAt, soundParts } from "../src/lib/sound-parts";

describe("a call's sound in parts", () => {
  it("is one part unless recording stopped and started again", () => {
    expect(soundParts({ state: "ready", url: "a", offset: 0 })).toEqual([{ url: "a", from: 0 }]);
    const parts = [{ url: "a", from: 0 }, { url: "b", from: 720 }];
    expect(soundParts({ state: "ready", url: "a", offset: 0, parts })).toEqual(parts);
    expect(soundParts({ state: "deleted" })).toEqual([]);
  });

  it("finds the part a quote is in, and its place there", () => {
    const parts = [{ from: 0 }, { from: 720 }];
    expect(partAt(parts, 65)).toEqual({ part: 0, at: 65 });
    expect(partAt(parts, 720)).toEqual({ part: 1, at: 0 });
    expect(partAt(parts, 800)).toEqual({ part: 1, at: 80 });
    // The first part could not be fetched: its quotes start what is left.
    expect(partAt([{ from: 720 }], 65)).toEqual({ part: 0, at: 0 });
    expect(partAt([], 65)).toEqual({ part: 0, at: 65 });
  });
});
