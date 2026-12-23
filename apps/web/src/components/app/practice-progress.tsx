import { NUMBER_QUESTIONS, practiceProgress, type PracticeProgress, PROGRESS_MIN_CALLS } from "@prepwon/domain";
import { LEVER_NAMES } from "@/lib/levers";
import { pageOf } from "@/lib/paging";
import { cn } from "@/lib/utils";
import { Pager } from "./pager";
import { Panel, PanelHead } from "./parts";

/** One bar for each of the five numbers, the problem and the next step, in rows. `wide` puts them side by side where the screen has room. */
function Counts({ progress: p, wide = false }: { progress: PracticeProgress; wide?: boolean }) {
  const rows = [
    ...p.numbers.map((n) => ({ name: LEVER_NAMES[n.lever], found: n.found, weak: n.lever === p.weakest })),
    { name: "The Problem", found: p.problem, weak: false },
    { name: "Next Step", found: p.nextStep, weak: false },
  ];
  return (
    <ul className={cn("m-0 grid list-none gap-x-4 gap-y-3 p-0", wide && "lg:grid-cols-7")}>
      {rows.map((r) => (
        <li key={r.name} className="flex flex-col justify-between gap-1.5">
          <span className={cn("flex items-baseline justify-between gap-3 text-sm", wide && "lg:h-full lg:flex-col lg:justify-between lg:gap-1")}>
            <span className={cn("font-semibold", r.weak ? "text-pw-ink" : "text-pw-ink2")}>
              {r.name}
              {r.weak && <span className="text-pw-warn"> · Most Missed</span>}
            </span>
            <span className="flex-none font-bold text-pw-ink tabular-nums">
              {r.found} of {p.calls}
            </span>
          </span>
          <span className="h-1.5 overflow-hidden rounded-full bg-pw-line" aria-hidden="true">
            <span className={cn("block h-full rounded-full", r.weak ? "bg-pw-warn" : "bg-pw-accent")} style={{ width: `${(r.found / p.calls) * 100}%` }} />
          </span>
        </li>
      ))}
    </ul>
  );
}

/** What to work on, in one line, or how many calls it takes to say. */
function advice(p: PracticeProgress): string {
  if (p.calls < PROGRESS_MIN_CALLS) {
    const more = PROGRESS_MIN_CALLS - p.calls;
    return `Finish ${more} more reviewed ${more === 1 ? "call" : "calls"} to see which number you miss most. A call needs at least a minute to be reviewed.`;
  }
  if (!p.weakest) return "You asked for all five numbers on every call.";
  return `You miss ${LEVER_NAMES[p.weakest]} most. The next owners give that number only when you ask for it directly: “${NUMBER_QUESTIONS[p.weakest]}”`;
}

const lastCalls = (p: PracticeProgress) => (p.calls === 1 ? "Last Reviewed Call" : `Last ${p.calls} Reviewed Calls`);

/** What the user gets and misses in practice. */
export function PracticeProgressPanel({ progress }: { progress: PracticeProgress | undefined }) {
  const p = progress ?? practiceProgress([]);
  // One line is not worth a box.
  if (p.calls === 0)
    return (
      <section aria-label="Your Progress">
        <p className="m-0 text-sm text-pw-ink2">{advice(p)}</p>
      </section>
    );
  return (
    <Panel aria-labelledby="progress-title">
      <PanelHead id="progress-title" title="Your Progress" aside={lastCalls(p)} />
      <div className="flex flex-col gap-4 px-4 pb-5 sm:px-5">
        <Counts progress={p} />
        <p className="m-0 text-[0.9375rem] text-pw-ink2">{advice(p)}</p>
      </div>
    </Panel>
  );
}

/** The same counts for everyone else in the company, for its owner. */
export function TeamProgressPanel({
  people,
  query,
}: {
  people: { id: string; name: string; progress: PracticeProgress | undefined }[];
  query: Record<string, string | undefined>;
}) {
  const { rows, ...page } = pageOf(people, query.team);
  return (
    <Panel aria-labelledby="team-progress-title">
      <PanelHead id="team-progress-title" title="Team Progress" />
      <ul className="m-0 list-none px-4 pb-2 sm:px-5">
        {rows.map(({ id, name, progress: p }) => (
          <li key={id} className="flex flex-col gap-3 border-t border-pw-line py-4 first:border-t-0 first:pt-0">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <h3 className="m-0 min-w-0 text-sm font-bold break-words text-pw-ink">{name}</h3>
              <span className="text-sm text-pw-ink2">{p ? lastCalls(p) : "No Reviewed Calls Yet"}</span>
            </div>
            {p && <Counts progress={p} wide />}
          </li>
        ))}
      </ul>
      <Pager of={page} param="team" query={query} label="Team Progress" />
    </Panel>
  );
}
