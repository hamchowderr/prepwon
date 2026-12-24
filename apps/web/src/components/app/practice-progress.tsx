import { NUMBER_QUESTIONS, practiceProgress, type PracticeProgress, PROGRESS_MIN_CALLS } from "@prepwon/domain";
import { LEVER_NAMES } from "@/lib/levers";
import { pageOf } from "@/lib/paging";
import { cn } from "@/lib/utils";
import { Pager } from "./pager";

/** The five numbers, the problem and the next step, with how many calls got each. `wide` is the long name that gets a row to itself where the rest go in pairs, so every row is full. */
const counted = (p: PracticeProgress) => [
  ...p.numbers.map((n) => ({ name: LEVER_NAMES[n.lever], found: n.found, weak: n.lever === p.weakest, wide: n.lever === "margin" })),
  { name: "The Problem", found: p.problem, weak: false, wide: false },
  { name: "Next Step", found: p.nextStep, weak: false, wide: false },
];

/** One bar for each. */
function Counts({ progress: p }: { progress: PracticeProgress }) {
  return (
    <ul className="m-0 grid list-none gap-3 p-0">
      {counted(p).map((r) => (
        <li key={r.name} className="flex flex-col justify-between gap-1.5">
          <span className="flex items-baseline justify-between gap-3 text-sm">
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

function Heading({ id, title, aside }: { id: string; title: string; aside?: string }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
      <h3 id={id} className="m-0 text-base font-extrabold text-pw-ink">
        {title}
      </h3>
      {aside && <span className="text-[0.8125rem] text-pw-ink3">{aside}</span>}
    </div>
  );
}

/** What the user gets and misses in practice. */
export function YourProgress({ progress }: { progress: PracticeProgress | undefined }) {
  const p = progress ?? practiceProgress([]);
  return (
    <section aria-labelledby="progress-title" className="flex flex-col gap-4">
      <Heading id="progress-title" title="Your Progress" aside={p.calls > 0 ? lastCalls(p) : undefined} />
      {p.calls > 0 && <Counts progress={p} />}
      <p className="m-0 text-[0.9375rem] text-pw-ink2">{advice(p)}</p>
    </section>
  );
}

/** People shown at a time, so they fit under the owner's own progress. */
const PEOPLE_A_PAGE = 3;

/** Everyone else in the company, for its owner: the same counts, small enough for several people at once. */
export function TeamProgress({
  people,
  query,
}: {
  people: { id: string; name: string; progress: PracticeProgress | undefined }[];
  query: Record<string, string | undefined>;
}) {
  const { rows, ...page } = pageOf(people, query.team, PEOPLE_A_PAGE);
  return (
    <section aria-labelledby="team-progress-title" className="flex flex-col gap-3 border-t border-pw-line pt-4">
      <Heading id="team-progress-title" title="Team Progress" />
      <ul className="m-0 list-none p-0">
        {rows.map(({ id, name, progress: p }) => (
          <li key={id} className="flex flex-col gap-1.5 border-t border-pw-line py-3 first:border-t-0 first:pt-0">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4">
              <h4 className="m-0 min-w-0 text-sm font-bold break-words text-pw-ink">{name}</h4>
              <span className="text-[0.8125rem] text-pw-ink3">{p ? lastCalls(p) : "No Reviewed Calls Yet"}</span>
            </div>
            {p && (
              <ul className="m-0 grid list-none grid-cols-2 gap-x-6 gap-y-1 p-0">
                {counted(p).map((r) => (
                  <li key={r.name} className={cn("flex items-baseline justify-between gap-2 text-xs", r.wide && "col-span-2", r.weak ? "font-bold text-pw-warn" : "text-pw-ink2")}>
                    <span>
                      {r.name}
                      {r.weak && <span className="sr-only"> · Most Missed</span>}
                    </span>
                    <span className="flex-none tabular-nums">
                      {r.found} of {p.calls}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>
      <div className="-mx-4 sm:-mx-5">
        <Pager of={page} param="team" query={query} label="Team Progress" />
      </div>
    </section>
  );
}
