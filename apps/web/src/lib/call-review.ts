import type { CallReview, PracticeQuote, PracticeReview } from "@prepwon/domain";
import { LEVER_NAMES } from "./levers";
import { NEXT_STEP_QUESTION } from "./practice";

/** One thing to get on a call, in practice and on the real one. */
export interface CallReviewRow {
  title: string;
  /** The report's problem, on a problem's row. */
  text: string | null;
  question: string;
  /** Null when practice did not cover it. */
  practiced: boolean | null;
  found: PracticeQuote | null;
}

/** The real call's review set against the same booking's practice, when it was practiced. */
export function callReviewRows(review: CallReview, practice: PracticeReview | null): CallReviewRow[] {
  return [
    ...review.problems.map((p) => ({
      title: `Problem · ${LEVER_NAMES[p.lever]}`,
      text: p.text,
      question: p.question,
      // Practice plays one of the report's problems, and a report made again may have others.
      practiced: practice?.problem.text === p.text ? !!practice.problem.found : null,
      found: p.found,
    })),
    ...review.numbers.map((n) => ({
      title: LEVER_NAMES[n.lever],
      text: null,
      question: n.question,
      practiced: practice ? !!practice.numbers.find((x) => x.lever === n.lever)?.found : null,
      found: n.found,
    })),
    { title: "Next Step", text: null, question: NEXT_STEP_QUESTION, practiced: practice ? !!practice.nextStep : null, found: review.nextStep },
  ];
}
