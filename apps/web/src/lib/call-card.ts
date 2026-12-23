import type { DealStage, Lever } from "@prepwon/domain";

/** Problems a card shows in full; the rest are behind its Problems item. */
export const CARD_PROBLEMS = 3;

/** What a call's card shows besides its name, time and bot. A count or state is left off the card when there is none. */
export interface CallFacts {
  industry: string | null;
  /** What the business does, from the report. */
  about: string | null;
  /** The report's first problems, up to `CARD_PROBLEMS`. */
  topProblems: string[];
  /** The lever the report says to start with. */
  start: Lever | null;
  questions: number;
  problems: number;
  practice: number;
  deal: { stage: DealStage; value: number | null; nextStep: string | null; nextAt: string | null } | null;
  notes: "transcribing" | "writing" | "ready" | "failed" | null;
  followUp: { shared: boolean; opens: number; accepted: boolean; email: boolean } | null;
  crm: "pending" | "done" | "failed" | null;
}

export const NO_FACTS: CallFacts = { industry: null, about: null, topProblems: [], start: null, questions: 0, problems: 0, practice: 0, deal: null, notes: null, followUp: null, crm: null };

/** The words behind a card's items, read when a rep points at the card. */
export interface CallPeek {
  questions: string[];
  problems: string[];
  practice: { at: string; seconds: number | null }[];
  notes: { summary: string; nextSteps: string[] } | null;
  followUp: { sharedAt: string | null; opens: string[]; acceptedAt: string | null; acceptedName: string | null; emailSubject: string | null } | null;
  crmNote: string | null;
}

/** How far off a call is: "Starts In 3 Hours", "Started 20 Minutes Ago". */
export function startsIn(iso: string, now: number): string {
  const minutes = Math.round((Date.parse(iso) - now) / 60_000);
  const off = Math.abs(minutes);
  const say = (n: number, unit: string) => `${n} ${unit}${n === 1 ? "" : "s"}`;
  const span = off < 60 ? say(off, "Minute") : off < 48 * 60 ? say(Math.round(off / 60), "Hour") : say(Math.round(off / 1440), "Day");
  if (off < 1) return "Starts Now";
  return minutes > 0 ? `Starts In ${span}` : `Started ${span} Ago`;
}
