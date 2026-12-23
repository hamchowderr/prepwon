import { type LastCall, type Lever, type Line, PRACTICE_INDUSTRIES, PRACTICE_MANNERS, type PracticeQuote, type PracticeReview } from "@prepwon/domain";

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

/** What a rep is told before a practice call. `audio`: the server also keeps its sound. */
export const practiceNotice = (audio: boolean) =>
  `You talk to an AI playing the owner. ${audio ? "The sound and the words are saved" : "What you both say is saved as text, with no audio"}, and the call ends at 15 minutes.`;

/** How many of the five numbers a review says the rep asked for. */
export const numbersFound = (r: Pick<PracticeReview, "numbers">): number => r.numbers.filter((n) => n.found).length;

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

/** What to ask when no next step was agreed. */
export const NEXT_STEP_QUESTION = "Can we set a time to go through it this week?";

/** What the user has not got in practice, to ask on the real call. */
export interface PracticeMisses {
  /** This booking's own practice, or how many recent calls in its industry when it was never practiced. */
  from: "booking" | number;
  numbers: { lever: Lever; question: string }[];
  /** The question that finds the owner's problem. Only from this booking's own practice: another owner has another problem. */
  problem: string | null;
  nextStep: boolean;
}

/** The parts missed on most of these calls, or null when there are none. */
export function practiceMisses(from: "booking" | "industry", reviews: PracticeReview[]): PracticeMisses | null {
  const [latest] = reviews;
  if (!latest) return null;
  const mostly = (missed: (r: PracticeReview) => boolean) => reviews.filter(missed).length * 2 > reviews.length;
  const numbers = latest.numbers.filter(({ lever }) => mostly((r) => !r.numbers.find((n) => n.lever === lever)?.found)).map(({ lever, question }) => ({ lever, question }));
  const problem = from === "booking" && !latest.problem.found ? latest.problem.question : null;
  const nextStep = mostly((r) => !r.nextStep);
  return numbers.length || problem || nextStep ? { from: from === "booking" ? from : reviews.length, numbers, problem, nextStep } : null;
}

/** What is still worth asking once an earlier call with the same prospect answered some of it, or null when nothing is. */
export function missesLeft(missed: PracticeMisses | null, last: Pick<LastCall, "numbers" | "answered"> | null): PracticeMisses | null {
  if (!missed || !last) return missed;
  const done = new Set(last.answered.map((a) => a.question));
  const numbers = missed.numbers.filter((n) => !last.numbers.some((k) => k.key === n.lever) && !done.has(n.question));
  const problem = missed.problem && !done.has(missed.problem) ? missed.problem : null;
  return numbers.length || problem || missed.nextStep ? { ...missed, numbers, problem } : null;
}

/** Seconds as a call timer shows them: 75 is "1:15". */
export function clock(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}
