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

/** The team's fixes, the best fit first, with what each is worth to this prospect. The panel adds the enquiries lost today beside each price. `tried` is what they had before, so nobody offers it again. */
export function CallFixes({ view: v, tried }: { view: RepView; tried: React.ReactNode }) {
  const fixes = (all: boolean) =>
    v.offers.map((o, i) => (
      <div
        key={o.offer.id}
        role="listitem"
        className={cn(
          "grid flex-none grid-cols-[1rem_minmax(0,1fr)_auto] items-baseline gap-x-2 rounded-pw-10 border border-pw-line bg-pw-surface px-2.5 py-1 text-xs leading-snug text-pw-ink2",
          i === 0 && o.fit === "strong" && "border-2 border-pw-good",
        )}
      >
        <span className="row-span-2 self-center font-serif text-xl text-pw-ink">{i + 1}</span>
        <b className="min-w-0 text-[0.9375rem] leading-snug break-words text-pw-ink">{o.offer.name}</b>
        <span className="text-right font-serif text-lg leading-tight whitespace-nowrap text-pw-good">{o.value > 0 ? `${money(o.value)}/yr` : "—"}</span>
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

  return (
    <div className="flex min-h-0 min-w-0 flex-col gap-2" data-testid="fixes">
      {tried && <div className="flex-none">{tried}</div>}
      <FitList
        heading={<h2 className={label}>Fixes To Weigh</h2>}
        title="Fixes To Weigh"
        more={`All ${v.offers.length} Fixes`}
        always={v.offers.some((o) => o.payoff?.lost)}
        full={<div role="list" className="flex flex-col gap-2">{fixes(true)}</div>}
        listClassName="flex flex-col gap-1"
        {...(v.offers.length > 0 && { role: "list", "data-testid": "offers" })}
      >
        {v.offers.length ? (
          fixes(false)
        ) : (
          <p className="m-0 rounded-pw-14 border border-pw-line bg-pw-surface p-4 text-sm text-pw-ink2">
            Fixes show once there are numbers to weigh them on. Add prices to your services to see what each is worth.
          </p>
        )}
      </FitList>
      {v.offers.some((o) => o.estimated) && <p className="m-0 flex-none text-xs text-pw-ink2">Figures use industry usual numbers until theirs are said.</p>}
    </div>
  );
}
