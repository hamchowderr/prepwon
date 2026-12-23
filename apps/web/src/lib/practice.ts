import { type Line, PRACTICE_INDUSTRIES, PRACTICE_MANNERS, type PracticeQuote, type PracticeReview } from "@prepwon/domain";

/** The industry and mood in a practice call's address, or null when either is not one we have. */
export function practiceChoice(industry: string | undefined, mood: string | undefined) {
  const picked = PRACTICE_INDUSTRIES.find((i) => i.id === industry);
  const manner = PRACTICE_MANNERS.find((m) => m.id === mood);
  return picked && manner ? { industry: picked, manner } : null;
}

/** The address to practice the same industry and mood again; the picker when the call was saved without them. */
export function practiceAgain(owner: { industry: string | null; manner: string | null }): string {
  const industry = PRACTICE_INDUSTRIES.find((i) => i.name === owner.industry);
  return industry && owner.manner ? `/app/practice/industry?industry=${industry.id}&mood=${owner.manner}` : "/app/practice";
}

/** How many of the five numbers a review says the rep asked for. */
export const numbersFound = (r: PracticeReview): number => r.numbers.filter((n) => n.found).length;

/** The most numbers found on one call in each industry, from the calls that have a review. */
export function bestByIndustry(calls: { owner: { industry: string | null }; review: PracticeReview | null }[]): Record<string, number> {
  const best: Record<string, number> = {};
  for (const { owner, review } of calls) {
    if (owner.industry && review) best[owner.industry] = Math.max(best[owner.industry] ?? 0, numbersFound(review));
  }
  return best;
}

/**
 * Where a review's quote starts in the call. The review keeps words, not
 * positions, and short lines repeat, so the pair closest together wins.
 */
export function quotedAt(lines: Line[], quote: PracticeQuote): number | null {
  const where = (rep: boolean, text: string) => lines.flatMap((l, i) => (l.rep === rep && l.text === text ? [i] : []));
  const replies = where(false, quote.owner);
  let best: { start: number; gap: number } | null = null;
  for (const rep of where(true, quote.rep)) {
    for (const owner of replies) {
      const gap = Math.abs(owner - rep);
      if (!best || gap < best.gap) best = { start: Math.min(rep, owner), gap };
    }
  }
  return best?.start ?? null;
}

/** Seconds as a call timer shows them: 75 is "1:15". */
export function clock(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}
