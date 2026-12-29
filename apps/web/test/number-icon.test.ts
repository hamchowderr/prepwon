import { BASE_INPUTS, LEVERS } from "@prepwon/domain";
import { describe, expect, it } from "vitest";
import { iconColor, NUMBER_ICONS } from "@/components/app/number-icon";
import { CATEGORY_COLORS } from "@/lib/levers";

describe("number icons", () => {
  it("gives every number its own picture", () => {
    const icons = Object.values(NUMBER_ICONS);
    expect(new Set(icons).size).toBe(icons.length);
  });

  it("colours the five numbers as their categories are everywhere else", () => {
    for (const lever of LEVERS) expect(iconColor(lever)).toBe(CATEGORY_COLORS[lever].tag);
    for (const key of [...BASE_INPUTS, "past"] as const) expect(iconColor(key)).toBe(CATEGORY_COLORS.tx.tag);
  });

  it("gives room for more work one colour, which no category has", () => {
    const taken = Object.values(CATEGORY_COLORS).map((c) => c.tag);
    expect(taken).not.toContain(iconColor("room"));
    for (const key of ["empty", "worth"] as const) expect(iconColor(key)).toBe(iconColor("room"));
  });
});
