import type { Problem } from "@prepwon/domain";
import { describe, expect, it } from "vitest";
import { talkingPoints } from "@/lib/talking-points";

const problem = (ask: string, basis: Problem["basis"] = "business"): Problem => ({ lever: "conv", problem: `${ask} may slip.`, quote: "Leave a message", source: "https://ridge.example/contact", ask, basis });

describe("talkingPoints", () => {
  it("shows a question from the research once, with the problem's quote", () => {
    const p = problem("Who answers the phone?");
    const points = talkingPoints({
      questions: [
        { from: "limit", ask: "How soon could a crew start?", why: "Shows the limit." },
        { from: "research", ask: p.ask, why: p.problem },
        { from: "usual", ask: "What happens to quiet quotes?", why: "Quotes go quiet." },
      ],
      problems: [p],
    });
    expect(points.map((t) => [t.ask, t.from, t.proof?.quote ?? null])).toEqual([
      ["How soon could a crew start?", "limit", null],
      ["Who answers the phone?", "business", "Leave a message"],
      ["What happens to quiet quotes?", "industry", null],
    ]);
  });

  it("keeps the problems the opening questions left out, after them", () => {
    const points = talkingPoints({ questions: [{ from: "mix", ask: "How does the work split?", why: "It differs." }], problems: [problem("A?"), problem("B?", "industry")] });
    expect(points.map((t) => [t.ask, t.from])).toEqual([["How does the work split?", "mix"], ["A?", "business"], ["B?", "industry"]]);
  });

  it("puts who else decides fourth, or last on a short list", () => {
    const whoElse = { ask: "Who else has a say?", why: "They can stop it." };
    const at = (n: number) => talkingPoints({ whoElse, problems: Array.from({ length: n }, (_, i) => problem(`${i}?`)) }).findIndex((t) => t.from === "decider");
    expect([at(6), at(3), at(1), at(0)]).toEqual([3, 3, 1, 0]);
    expect(talkingPoints({ whoElse: null, problems: [] })).toEqual([]);
  });

  it("puts what they tried before fifth, after who else decides", () => {
    const [whoElse, tried] = [{ ask: "Who else has a say?", why: "" }, { ask: "What have you tried?", why: "" }];
    const from = (n: number) => talkingPoints({ whoElse, tried, problems: Array.from({ length: n }, (_, i) => problem(`${i}?`)) }).map((t) => t.from).slice(0, 5);
    expect(from(6)).toEqual(["business", "business", "business", "decider", "tried"]);
    expect(from(0)).toEqual(["decider", "tried"]);
  });

  it("opens an older report with the mix question, then its problems", () => {
    expect(talkingPoints({ askFirst: "Which work is most?", problems: [problem("A?")] }).map((t) => t.ask)).toEqual(["Which work is most?", "A?"]);
    expect(talkingPoints({ askFirst: null, problems: [] })).toEqual([]);
  });
});
