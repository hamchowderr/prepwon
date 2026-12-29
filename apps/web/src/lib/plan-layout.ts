import { type PriceLine, runningText } from "@prepwon/domain";

/**
 * How the parts of an owner's page share a row. What a call gives is never the same length twice, so
 * a part picks its layout from what it holds, and nothing stands beside a blank column.
 */

/** Characters on a line across the whole page, and what a line of text takes in pixels. */
const ACROSS = 128;
const LINE = 24;

/** Whether columns holding these texts would end more than three lines apart. They then go in rows. */
export function uneven(texts: string[], columns = texts.length): boolean {
  const lengths = texts.map((t) => t.length);
  return ((Math.max(...lengths) - Math.min(...lengths)) * columns) / ACROSS > 3;
}

/** How many columns the texts can stand in: all in one row, four as two by two, or 1 when each needs a row of its own. */
export function columnsFor(texts: string[]): number {
  return [texts.length, ...(texts.length === 4 ? [2] : [])].find((n) => !uneven(texts, n)) ?? 1;
}

/** One item: its picture beside its words across the row, the picture on the other side in every second row and the words against it, so rows of few words leave no blank column. */
export const besidePicture = "grid gap-4 md:grid-cols-[1.2fr_1fr] md:items-center md:gap-12 md:even:grid-cols-[1fr_1.2fr] md:even:[&>*:first-child]:order-2 md:even:[&>*:last-child]:justify-self-end";

/** Tailwind's columns for each number of them. */
export const COLUMNS = ["", "", "md:grid-cols-2", "md:grid-cols-3", "md:grid-cols-2 lg:grid-cols-4"];

const lines = (text: string, across: number) => Math.ceil(text.length / across) * LINE;

/** About how tall a list of services is in pixels, with this many characters on a line. */
function listHeight(services: PriceLine[], across: number): number {
  const texts = (l: PriceLine) => [l.does, l.fixes, runningText(l), ...(l.trial ? ["Trial", l.trial.works, l.trial.after, "Full price"] : [])];
  return services.reduce((sum, l) => sum + 68 + texts(l).reduce((n, t) => n + (t ? lines(t, across) : 0), 0), 0);
}

/** Whether a list of services is short enough for the total to stand beside it. */
export const totalBeside = (services: PriceLine[], intro: string | null) => listHeight(services, ACROSS / 2.4) + lines(intro ?? "", ACROSS / 2) <= 440;

/** Whether two ways to start can stand side by side without one ending far above the other, on a laptop and on a tablet. */
export const waysBeside = (a: PriceLine[], b: PriceLine[]) =>
  // A trial brings lines of terms, which wrap differently in every width.
  a.filter((l) => l.trial).length === b.filter((l) => l.trial).length && [ACROSS / 2.4, ACROSS / 4].every((across) => Math.abs(listHeight(a, across) - listHeight(b, across)) <= 40);
