import type { ReportChanges, ReportStep } from "@prepwon/domain";
import { Check, Circle, LoaderCircle } from "lucide-react";
import { LocalTime } from "@/components/app/local-time";
import { Panel } from "@/components/app/parts";
import { Refresh } from "@/components/app/refresh";
import { runState } from "@/lib/report-run";
import type { BookedCall } from "@/lib/server/calls";
import { cn } from "@/lib/utils";

/** As wide as its words, never the page. */
const box = "w-fit max-w-full px-4 py-3 text-sm text-pw-ink2";

const ICONS = {
  done: <Check className="size-4 flex-none text-pw-good" aria-hidden="true" />,
  now: <LoaderCircle className="size-4 flex-none animate-spin text-pw-accent motion-reduce:animate-none" aria-hidden="true" />,
  next: <Circle className="size-4 flex-none text-pw-ink3" aria-hidden="true" />,
};
const SAID = { done: "Done", now: "In progress", next: "Not started" };

function Steps({ step, earlier }: { step: ReportStep | null; earlier: boolean }) {
  return (
    <Panel aria-labelledby="run-title" className={box}>
      <Refresh seconds={5} />
      <h2 id="run-title" className="m-0 text-sm font-extrabold text-pw-ink">
        Making This Report
      </h2>
      <ol className="m-0 mt-2 flex list-none flex-col gap-x-5 gap-y-1.5 p-0 lg:flex-row lg:flex-wrap">
        {runState(step).map((s) => (
          <li key={s.id} aria-current={s.state === "now" ? "step" : undefined} className={cn("flex items-center gap-1.5", s.state === "now" && "font-bold text-pw-ink")}>
            {ICONS[s.state]}
            {s.label}
            <span className="sr-only">: {SAID[s.state]}</span>
          </li>
        ))}
      </ol>
      {earlier && <p className="m-0 mt-2">The earlier report stays here until the new one is ready.</p>}
    </Panel>
  );
}

function Changes({ changes: c }: { changes: ReportChanges }) {
  const rows = [
    ["New", c.found],
    ["Changed", c.changed],
    ["Not Found This Time", c.gone],
  ] as const;
  const some = rows.filter(([, labels]) => labels.length > 0);
  return (
    <Panel role="status" className={box}>
      <b className="text-pw-ink">
        Run Again <LocalTime iso={c.at} />.
      </b>{" "}
      {some.length === 0 && "Nothing new was found."}
      {some.map(([name, labels]) => (
        <span key={name} className="mr-3">
          <b className="text-pw-ink">{name}:</b> {labels.join(", ")}.
        </span>
      ))}
    </Panel>
  );
}

/** What the report's run is doing, or how its last one ended. Nothing for a report made once. */
export function ReportRunStatus({ call }: { call: BookedCall }) {
  const r = call.report;
  if (!r || call.cancelledAt) return null;
  if (r.stalled)
    return (
      <Panel role="status" className={box}>
        <b className="text-pw-ink">This run stopped before the end.</b> Run the report again.
      </Panel>
    );
  if (r.status === "researching") return <Steps step={r.step ?? null} earlier={!!r.content} />;
  if (r.failed)
    return (
      <Panel role="status" className={box}>
        <b className="text-pw-ink">The last run did not replace this report.</b> {r.failed} What you see is the earlier report.
      </Panel>
    );
  return r.changes ? <Changes changes={r.changes} /> : null;
}
