import type { ReportStep } from "@prepwon/domain";

const STEPS: { id: ReportStep; label: string }[] = [
  { id: "read", label: "Reading Their Website And Google" },
  { id: "answer", label: "Finding The Answers" },
  { id: "rankings", label: "Checking Google And Maps Rankings" },
  { id: "problems", label: "Writing The Questions" },
];

export type StepState = "done" | "now" | "next";

/** Each step of a report's run and where it stands. A run that has not said where it is has just started. */
export function runState(step: ReportStep | null): { id: ReportStep; label: string; state: StepState }[] {
  const at = Math.max(0, STEPS.findIndex((s) => s.id === step));
  return STEPS.map((s, i) => ({ ...s, state: i < at ? "done" : i === at ? "now" : "next" }));
}
