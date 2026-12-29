import type { Problem, Report } from "@prepwon/domain";

/** One thing to ask on the call. `proof` is the problem it rests on, with its quote, when the research found one. */
export interface TalkingPoint {
  ask: string;
  why: string;
  from: "mix" | "limit" | "decider" | "tried" | "business" | "industry";
  proof: Problem | null;
}

const MIX_WHY = "Their site does not show which is most of the work, and the usual numbers differ for each.";

/**
 * Everything to ask, once each: the opening questions in their order, then the problems they left out.
 * A question from the research is the same text as its problem, so the two become one point.
 * Who else decides comes fourth and what they tried before fifth, where both are seen without opening the rest.
 */
export function talkingPoints(report: Pick<Report, "questions" | "askFirst" | "whoElse" | "tried" | "problems">): TalkingPoint[] {
  const fromProblem = (p: Problem): TalkingPoint => ({ ask: p.ask, why: p.problem, from: p.basis, proof: p });
  const opening: TalkingPoint[] = report.questions?.length
    ? report.questions.map((q) => {
        const proof = q.from === "research" ? report.problems.find((p) => p.ask === q.ask) : undefined;
        if (proof) return fromProblem(proof);
        return { ask: q.ask, why: q.why, from: q.from === "usual" ? "industry" : q.from === "research" ? "business" : q.from, proof: null };
      })
    : report.askFirst
      ? [{ ask: report.askFirst, why: MIX_WHY, from: "mix", proof: null }]
      : [];
  const asked = new Set(opening.map((t) => t.ask));
  const points = [...opening, ...report.problems.filter((p) => !asked.has(p.ask)).map(fromProblem)];
  if (report.whoElse) points.splice(3, 0, { ...report.whoElse, from: "decider", proof: null });
  if (report.tried) points.splice(4, 0, { ...report.tried, from: "tried", proof: null });
  return points;
}
