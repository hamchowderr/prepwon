import type { Problem, Report } from "@prepwon/domain";

/** One thing to ask on the call. `proof` is the problem it rests on, with its quote, when the research found one. */
export interface TalkingPoint {
  ask: string;
  why: string;
  from: "mix" | "limit" | "business" | "industry";
  proof: Problem | null;
}

const MIX_WHY = "Their site does not show which is most of the work, and the usual numbers differ for each.";

/**
 * Everything to ask, once each: the opening questions in their order, then the problems they left out.
 * A question from the research is the same text as its problem, so the two become one point.
 */
export function talkingPoints(report: Pick<Report, "questions" | "askFirst" | "problems">): TalkingPoint[] {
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
  return [...opening, ...report.problems.filter((p) => !asked.has(p.ask)).map(fromProblem)];
}
