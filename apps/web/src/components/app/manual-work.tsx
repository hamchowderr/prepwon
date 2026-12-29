import { money } from "@prepwon/domain";
import { WORK_NAMES, workText } from "@/lib/levers";
import type { RepView } from "@/lib/live";
import { cn } from "@/lib/utils";

const label = "m-0 text-xs font-bold tracking-[0.08em] whitespace-nowrap uppercase";

/** What work done by hand costs, part by part in the owner's words, then added up. `compact` shows the parts only until they add up, and fewer of the sums. */
export function ManualWork({ work, compact = false }: { work: NonNullable<RepView["work"]>; compact?: boolean }) {
  const { parts, total, price } = work;
  return (
    <section>
      <h2 className={cn(label, "mb-1.5 text-pw-ink2")}>Work Done By Hand</h2>
      <div className="overflow-hidden rounded-pw-14 border border-pw-line bg-pw-surface" data-testid="work">
        {!(compact && total) && (
          <ul className="m-0 list-none p-0">
            {parts.map((p) => (
              <li key={p.key} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 border-t border-pw-line px-4 py-2 first:border-t-0">
                <span className="min-w-0">
                  <b className="block text-pw-ink">{WORK_NAMES[p.key]}</b>
                  <span className="block text-sm break-words text-pw-ink2">“{p.quote}”</span>
                </span>
                <span className="font-serif text-xl whitespace-nowrap text-pw-ink tabular-nums">{workText(p)}</span>
              </li>
            ))}
          </ul>
        )}
        <p className="m-0 border-t border-pw-line bg-pw-good-bg px-3 py-2 text-sm text-pw-ink">
          {total ? (
            <>
              Costs them <b className="text-pw-good">{money(total.cost.week)} a week</b>,{!compact && ` ${money(total.cost.month)} a month,`} {money(total.cost.year)} a year{!compact && ` and ${money(total.cost.threeYears)} over three years`}. A tenth of a year is{" "}
              <b>{money(price!)}</b>, a price to hold yours against.
            </>
          ) : (
            "Adds up once you have the people, their hours and what an hour costs."
          )}
        </p>
      </div>
    </section>
  );
}
