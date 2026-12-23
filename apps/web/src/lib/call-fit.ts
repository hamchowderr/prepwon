import { CARD_PROBLEMS } from "./call-card";
import type { CallGroup } from "./call-name";

/**
 * How many call cards fit the window, so the Calls page never scrolls on a
 * computer. Heights are in the app's spacing unit (`--spacing`), which grows and
 * shrinks with the text size a user picks, and follow `CallCard`: every line of a
 * card is one line of text, except a problem or the description, which take up to two.
 */

/** The parts of a card that change its height. */
export interface CardShape {
  group: CallGroup;
  /** Problems written out on a full card. */
  problems: number;
  /** Has a description, shown when there are no problems. */
  about: boolean;
  /** Has a "Start With" line. */
  start: boolean;
  /** Has a "Next Step" line. */
  next: boolean;
  /** Icons with counts and states at the foot, two to a row. */
  items: number;
  bot: boolean;
}

const LINE = 5;
const GAP = 2;
const NAME = 10;
const BOT = 8;
const BORDER_PX = 2;
/** The space between cards: `gap-3`. */
const BETWEEN = 3;

/** A card's tallest possible height, in spacing units. A dense card has less padding and leaves its problems behind their icon. */
export function cardUnits(c: CardShape, dense: boolean): number {
  const blocks = [NAME, LINE, LINE, LINE];
  if (c.group === "upcoming" && !dense) {
    const problems = Math.min(c.problems, CARD_PROBLEMS);
    if (problems) blocks.push(LINE + problems * 2 * LINE + 1.5 + (problems - 1));
    else {
      if (c.about) blocks.push(2 * LINE);
      if (c.start) blocks.push(LINE);
    }
  }
  if (c.group === "past" && c.next) blocks.push(LINE);
  const rows = Math.ceil(c.items / 2);
  const foot = [...(rows ? [rows * LINE + (rows - 1) * 1.5] : []), ...(c.bot ? [BOT] : [])];
  if (foot.length) blocks.push(foot.reduce((a, b) => a + b) + (foot.length - 1) * GAP);
  return blocks.reduce((a, b) => a + b) + (blocks.length - 1) * GAP + (dense ? 6 : 8);
}

/** The space cards have: how many sit side by side, the height left in the window, and a spacing unit in pixels. */
export interface Room {
  columns: number;
  height: number;
  unit: number;
}

/**
 * The cards to a page, and whether they are dense. Full cards when all of them,
 * or at least two rows, fit; dense ones when that fits more. Always one row, so a
 * very short window still shows calls.
 */
export function fitCards(full: CardShape[], dense: CardShape[], { columns, height, unit }: Room): { size: number; dense: boolean } {
  const rows = (cards: CardShape[], isDense: boolean) => {
    const tallest = Math.max(1, ...cards.map((c) => cardUnits(c, isDense) * unit + BORDER_PX));
    return Math.max(1, Math.floor((height + BETWEEN * unit) / (tallest + BETWEEN * unit)));
  };
  const fullRows = rows(full, false);
  if (fullRows >= 2 || fullRows * columns >= full.length) return { size: fullRows * columns, dense: false };
  const denseRows = rows(dense, true);
  return denseRows > fullRows ? { size: denseRows * columns, dense: true } : { size: fullRows * columns, dense: false };
}
