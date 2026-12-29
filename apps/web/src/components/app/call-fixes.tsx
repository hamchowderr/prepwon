import { amountsText, money, payoffText } from "@prepwon/domain";
import { FitList } from "@/components/app/fit-list";
import { Chip } from "@/components/app/parts";
import { CATEGORY_NAMES } from "@/lib/levers";
import type { RepView } from "@/lib/live";
import { cn } from "@/lib/utils";

const label = "m-0 text-xs font-bold tracking-[0.08em] whitespace-nowrap uppercase";

const FIT: Record<RepView["offers"][number]["fit"], { text: string; tone: "good" | "live" | "plain" }> = {
  strong: { text: "Fits The Gap", tone: "good" },
  possible: { text: "Possible", tone: "live" },
  ask: { text: "Ask First", tone: "plain" },
};

/** As many as a rep can hold against each other while they talk. */
const FIXES_SHOWN = 3;

/** The team's fixes, the best fit first, with what each is worth to this prospect. The panel adds the enquiries lost today beside each price. */
export function CallFixes({ view: v }: { view: RepView }) {
  const fixes = (all: boolean) =>
    v.offers.map((o, i) => (
      <div
        key={o.offer.id}
        role="listitem"
        className={cn(
          "grid flex-none grid-cols-[1rem_minmax(0,1fr)_auto] items-baseline gap-x-2 rounded-pw-10 border border-pw-line bg-pw-surface px-3 py-2.5 text-sm leading-snug text-pw-ink2 fit:py-4 fit-short:py-1.5",
          i === 0 && o.fit === "strong" && "border-2 border-pw-good",
        )}
      >
        <span className="row-span-2 self-center font-serif text-xl text-pw-ink">{i + 1}</span>
        <b className="min-w-0 text-lg leading-snug break-words text-pw-ink">{o.offer.name}</b>
        <span className="text-right font-serif text-2xl leading-tight whitespace-nowrap text-pw-good">{o.value > 0 ? `${money(o.value)}/yr` : "—"}</span>
        <span className="min-w-0">
          {CATEGORY_NAMES[o.offer.lever]} · {amountsText(o.offer, "No Price Set")}
          {o.paybackDays != null ? ` · Pays back in ${o.paybackDays} days` : ""}
        </span>
        <span className="justify-self-end">
          <Chip tone={FIT[o.fit].tone} className="px-2 py-0">{FIT[o.fit].text}</Chip>
        </span>
        {o.fromWork && <span className="col-span-2 col-start-2">What the work by hand costs them today</span>}
        {o.payoff && (
          <span className="col-span-2 col-start-2" data-testid="payoff">
            <b className="text-pw-ink">{payoffText(o.payoff).needed}</b>
            {all && ` ${payoffText(o.payoff).lost}`}
          </span>
        )}
        {o.ask && <span className="col-span-2 col-start-2">Ask: {o.ask}</span>}
      </div>
    ));

  if (!v.offers.length) return <p className="m-0 py-3 text-base text-pw-ink2">Fixes show once there are numbers to weigh them on.</p>;
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col" data-testid="fixes">
      {v.tried && (
        <p className="mt-3 mb-0 flex-none text-sm leading-snug break-words text-pw-ink2" data-testid="tried-beside">
          <b className="text-pw-ink">Tried before</b> “{v.tried.quote}”
        </p>
      )}
      <FitList
        heading={<h2 className={label}>Best Fit First</h2>}
        title="Fixes To Weigh"
        more={`All ${v.offers.length} Fixes`}
        max={FIXES_SHOWN}
        always={v.offers.some((o) => o.payoff?.lost)}
        full={<div role="list" className="flex flex-col gap-2">{fixes(true)}</div>}
        listClassName="flex flex-col gap-2"
        role="list"
        data-testid="offers"
      >
        {fixes(false)}
      </FitList>
      {v.offers.some((o) => o.estimated) && <p className="mt-2 mb-0 flex-none text-xs text-pw-ink2">Figures use industry usual numbers until theirs are said.</p>}
    </div>
  );
}
