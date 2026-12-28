import type { FunnelStage, SaidPeriod, WaitingCost } from "@prepwon/domain";
import { percent } from "@prepwon/domain";
import { H, usd } from "@/components/plan/parts";

const LOST: Record<WaitingCost["stage"], string> = {
  reached: "never hear back",
  booked: "do not book",
  showed: "do not show up",
};
const THROUGH: Record<FunnelStage, string> = {
  reached: "hear back",
  booked: "book",
  showed: "show up",
  closed: "buy",
};

const inPeriod = (w: WaitingCost, per: SaidPeriod) => (per === "year" ? w.amount.month * 12 : w.amount[per]!);

/** How the other periods follow from the one they counted in. */
function periodsNote({ per, days }: WaitingCost): string {
  if (days !== null) return `A week is the ${days} days you are open, and a month is a twelfth of 52 weeks.`;
  return per === "month" || per === "year" ? "A week is the year divided by 52." : "A month is a twelfth of 52 weeks.";
}

/** What the gap costs while nothing changes, and the sum it comes from. Every number in it is the owner's. */
export function Waiting({ waiting: w }: { waiting: WaitingCost }) {
  const amounts = (["day", "week", "month"] as const).flatMap((p) => (w.amount[p] === null ? [] : [{ p, value: w.amount[p] }]));
  const sum = [
    { value: w.enquiries.toLocaleString("en-US"), label: `enquiries a ${w.per}` },
    ...w.before.map((s) => ({ value: percent(s.share), label: THROUGH[s.stage] })),
    { value: percent(w.lost), label: LOST[w.stage] },
    ...w.after.map((s) => ({ value: percent(s.share), label: `would ${THROUGH[s.stage]}` })),
    { value: usd(w.sale), label: "for each sale" },
  ];
  return (
    <>
      <H>What Waiting Costs</H>
      <dl className={`mt-6 mb-0 grid gap-x-10 gap-y-5 ${amounts.length === 3 ? "sm:grid-cols-3" : "sm:grid-cols-2"}`}>
        {amounts.map(({ p, value }) => (
          <div key={p} className="border-t-4 border-hot pt-3">
            <dt className="text-lg text-muted-foreground">A {p}</dt>
            <dd className="m-0 text-4xl font-extrabold tracking-tight text-brand-text tabular-nums md:text-5xl">{usd(value)}</dd>
          </div>
        ))}
      </dl>
      <h3 className="mt-8 mb-0 text-xl font-bold">The Sum, From Your Numbers</h3>
      <ol className="mt-3 mb-0 flex list-none flex-col gap-y-2 p-0 text-lg md:flex-row md:flex-wrap md:gap-x-3" data-testid="waiting-sum">
        {sum.map((x, i) => (
          <li key={x.label}>
            <span className={`inline-block w-6 text-muted-foreground md:w-auto md:pr-3 ${i ? "" : "md:hidden"}`}>{i > 0 && "×"}</span>
            <strong className="tabular-nums">{x.value}</strong> {x.label}
          </li>
        ))}
        <li>
          <span className="inline-block w-6 text-muted-foreground md:w-auto md:pr-3">=</span>
          <strong className="tabular-nums">{usd(inPeriod(w, w.per))}</strong> a {w.per}
        </li>
      </ol>
      <p className="mt-4 mb-0 max-w-3xl text-muted-foreground">
        This is what the ones you lose would bring in if they bought as often as the rest, before costs. {periodsNote(w)}
      </p>
    </>
  );
}
