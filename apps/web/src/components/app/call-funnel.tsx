import { type FunnelGap, money, PERIODS, type Period } from "@prepwon/domain";
import { Chip } from "@/components/app/parts";
import type { RepView } from "@/lib/live";
import { FUNNEL_NAMES, funnelText } from "@/lib/levers";
import { cn } from "@/lib/utils";

const label = "m-0 text-xs font-bold tracking-[0.08em] whitespace-nowrap uppercase";

const PERIOD_NAMES: Record<Period, string> = { day: "A Day", week: "A Week", month: "A Month", year: "A Year", threeYears: "Three Years" };
const LOST: Record<FunnelGap["stage"], string> = { reached: "never hear back", booked: "never book", showed: "never show up" };
const CASES = [["worst", "Worst"], ["realistic", "Realistic"], ["best", "Best"]] as const;

/** A figure short enough for a phone's table: $67,200, then $806K and $2.4M. */
const short = (n: number) => (n < 100_000 ? money(n) : new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", notation: "compact", maximumSignificantDigits: 3 }).format(n));
const count = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: n < 10 ? 1 : 0 });

/** An enquiry's way to a sale in the owner's numbers, the line that says them back, and what winning part of the gap back brings. */
export function CallFunnel({ funnel }: { funnel: NonNullable<RepView["funnel"]> }) {
  const { rows, restate, gap } = funnel;
  return (
    <section>
      <h2 className={cn(label, "mb-2 text-pw-ink2")}>From Enquiry To Sale</h2>
      <div className="overflow-hidden rounded-pw-14 border border-pw-line bg-pw-surface">
        <ul className="m-0 list-none p-0 sm:flex" data-testid="funnel">
          {rows.map((r) => (
            <li key={r.key} className="flex min-w-0 flex-1 items-center justify-between gap-2 border-t border-pw-line px-4 py-2 first:border-t-0 sm:flex-col sm:items-start sm:justify-start sm:gap-0.5 sm:border-t-0 sm:border-l sm:px-3 sm:py-3 sm:first:border-l-0">
              <span className="text-sm text-pw-ink2">{FUNNEL_NAMES[r.key]}</span>
              {r.value === null ? <Chip>Ask</Chip> : <span className="font-serif text-xl whitespace-nowrap text-pw-ink tabular-nums">{funnelText(r)}</span>}
            </li>
          ))}
        </ul>
        {restate && (
          <p className="m-0 border-t border-pw-line px-4 py-3 text-[0.9375rem] text-pw-ink" data-testid="restate">
            <b className="text-pw-accent">Say it back</b> “{restate}”
          </p>
        )}
        {gap && <Gap gap={gap} />}
      </div>
    </section>
  );
}

function Gap({ gap }: { gap: FunnelGap }) {
  const { say, recovery, lost, stage, daysSaid } = gap;
  return (
    <div className="border-t border-pw-line bg-pw-good-bg px-4 py-3" data-testid="funnel-gap">
      <p className="m-0 text-[0.9375rem] text-pw-ink">
        About <b>{count(lost.month)} a month</b> {LOST[stage]}.{" "}
        {say.revenue ? (
          <>
            Say fixing it brings in about <b className="text-pw-good">{money(say.revenue.month)} a month</b>, half of the realistic case.
          </>
        ) : (
          "Ask what a sale is worth to put money on it."
        )}
      </p>
      <table className="mt-2 w-full border-collapse text-sm tabular-nums">
        <thead>
          <tr className="text-pw-ink2">
            <th scope="col" className="py-1 text-left font-normal">
              {say.revenue ? "Brings In" : "Extra Sales"}
            </th>
            {CASES.map(([key, name]) => (
              <th key={key} scope="col" className="py-1 text-right font-normal">
                {name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {PERIODS.map((p) => (
            <tr key={p} className="border-t border-pw-line">
              <th scope="row" className="py-1 text-left font-normal text-pw-ink">
                {PERIOD_NAMES[p]}
              </th>
              {CASES.map(([key]) => {
                const { revenue, sales } = recovery[key];
                return (
                  <td key={key} className={cn("py-1 text-right text-pw-ink", key === "realistic" && "font-bold")}>
                    {revenue ? short(revenue[p]) : count(sales[p])}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 mb-0 text-xs text-pw-ink2">
        Winning back 10%, 20% or 33% of them, at the rate they buy today.{!daysSaid && " A day counts five days a week until they say how many they are open."}
      </p>
    </div>
  );
}

/** What an enquiry gets today, as they answered it. The first open one shows its question. */
export function SystemChecks({ checks }: { checks: RepView["checks"] }) {
  const next = checks.find((c) => c.yes === null);
  return (
    <section>
      <h2 className={cn(label, "mb-2 text-pw-ink2")}>What An Enquiry Gets Today</h2>
      <ul className="m-0 flex list-none flex-wrap gap-2 p-0 text-sm" data-testid="checks">
        {checks.map((c) => (
          <li
            key={c.key}
            className={cn("rounded-pw-8 border px-2.5 py-1", c.yes === null ? "border-dashed border-pw-ink3 text-pw-ink2" : c.yes ? "border-pw-good bg-pw-good-bg text-pw-good" : "border-pw-warn bg-pw-warn-bg text-pw-warn")}
          >
            {c.name} · {c.yes === null ? "Ask" : c.yes ? "Yes" : "No"}
          </li>
        ))}
      </ul>
      {next && <p className="mt-2 mb-0 text-sm text-pw-ink2">Ask: “{next.ask}”</p>}
    </section>
  );
}
