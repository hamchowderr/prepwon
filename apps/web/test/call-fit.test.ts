import { describe, expect, it } from "vitest";
import { type CardShape, cardUnits, fitCards } from "@/lib/call-fit";

const upcoming: CardShape = { group: "upcoming", problems: 2, about: true, start: true, next: false, items: 2, bot: true };
const inShort: CardShape = { ...upcoming, items: 3 };
const many = (c: CardShape, n = 20) => Array.from({ length: n }, () => c);
const room = (columns: number, height: number) => ({ columns, height, unit: 4 });

describe("how many call cards fit the window", () => {
  it("knows a card's height from its lines", () => {
    const bare: CardShape = { group: "cancelled", problems: 0, about: false, start: false, next: false, items: 0, bot: false };
    expect(cardUnits(bare, false)).toBe(39);
    expect(cardUnits(bare, true)).toBe(37);
    expect(cardUnits({ ...bare, group: "past", next: true, items: 5, bot: true }, false)).toBe(76);
    // Problems take the description's place, and a dense card has neither.
    expect(cardUnits(upcoming, false)).toBeGreaterThan(cardUnits({ ...upcoming, problems: 0 }, false));
    expect(cardUnits(upcoming, true)).toBe(cardUnits({ ...upcoming, problems: 0, about: false, start: false }, true));
    expect(cardUnits({ ...upcoming, problems: 9 }, false)).toBe(cardUnits(upcoming, false));
  });

  it("fills the window with full rows of full cards", () => {
    expect(fitCards(many(upcoming), many(inShort), room(4, 800))).toEqual({ size: 8, dense: false });
    expect(fitCards(many(upcoming, 3), many(inShort, 3), room(4, 400))).toEqual({ size: 4, dense: false });
  });

  it("makes cards dense when a second row then fits, and not when it still doesn't", () => {
    expect(fitCards(many(upcoming), many(inShort), room(3, 600))).toEqual({ size: 6, dense: true });
    expect(fitCards(many(upcoming), many(inShort), room(3, 400))).toEqual({ size: 3, dense: false });
  });

  it("goes by the tallest card of the list, so every page holds the same number", () => {
    const short: CardShape = { ...upcoming, problems: 0, about: false, start: false };
    expect(fitCards(many(short), many(short), room(4, 620)).size).toBe(8);
    expect(fitCards([...many(short), { ...upcoming }], [...many(short), inShort], room(4, 620))).toEqual({ size: 8, dense: true });
  });

  it("always shows a row, and takes larger text into account", () => {
    expect(fitCards(many(upcoming), many(inShort), room(3, 50)).size).toBe(3);
    expect(fitCards([], [], room(3, 500)).size).toBeGreaterThan(0);
    expect(fitCards(many(upcoming), many(inShort), { ...room(4, 760), unit: 4.6 }).dense).toBe(true);
  });
});
