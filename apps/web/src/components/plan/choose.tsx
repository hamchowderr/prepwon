import { filledMonthly, monthlyOf, type PriceLine, type ProspectBlocks, amountsText, totalOf, weekItAddsUp } from "@prepwon/domain";
import { CircleCheck } from "lucide-react";
import { H, usd } from "@/components/plan/parts";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";

const WEEKS = 26;

/** The services with their prices, each on a switch, and what the chosen ones come to. */
export function Choose({
  lines,
  on,
  setOn,
  intro,
  capacity,
  filled,
  done,
}: {
  lines: PriceLine[];
  on: string[];
  setOn: (ids: string[]) => void;
  intro: string | null;
  capacity: NonNullable<ProspectBlocks["capacity"]> | null;
  filled: number;
  /** Accepted already: the choice is made. */
  done: boolean;
}) {
  const chosen = lines.filter((l) => on.includes(l.serviceId));
  const total = totalOf(chosen);
  const monthly = monthlyOf(chosen);
  const week = capacity && total ? weekItAddsUp(capacity, filled, total, monthly ?? 0) : null;
  // Paid by the month only: their month beside ours, since there is no one price to add up to.
  const month = capacity && monthly && !total ? filledMonthly(capacity, filled) : null;
  const onRequest = chosen.some((l) => l.price === null && l.monthly == null);
  const big = "block text-5xl font-extrabold tracking-tight tabular-nums lg:text-6xl";
  return (
    <div className="grid gap-8 md:grid-cols-[1.5fr_1fr] md:items-start md:gap-12">
      <div className="min-w-0">
        <H>{lines.length > 1 ? "Choose Where To Start" : "What We Will Build"}</H>
        {intro && <p className="mt-3 mb-0 max-w-xl text-lg whitespace-pre-line text-muted-foreground">{intro}</p>}
        <ul className="mt-6 mb-0 list-none p-0">
          {lines.map((l) => {
            const is = on.includes(l.serviceId);
            return (
              <li key={l.serviceId} className="border-t-2 py-5 last:border-b-2">
                <label className={`flex gap-5 ${done || lines.length === 1 ? "" : "cursor-pointer"}`}>
                  {lines.length > 1 && !done && (
                    <Switch
                      checked={is}
                      onCheckedChange={(v) => setOn(v ? [...on, l.serviceId] : on.filter((x) => x !== l.serviceId))}
                      aria-label={l.name}
                      className="mt-1 mr-2 origin-left scale-140 data-[state=unchecked]:bg-input"
                    />
                  )}
                  <span className={`min-w-0 flex-1 transition-opacity ${is ? "" : "opacity-60"}`}>
                    <span className="flex flex-wrap items-baseline justify-between gap-x-4">
                      <strong className="text-xl">{l.name}</strong>
                      <span className="text-xl font-bold tabular-nums">{amountsText(l, "Price On Request")}</span>
                    </span>
                    {l.does && <span className="mt-1 block text-muted-foreground">{l.does}</span>}
                    {l.fixes && (
                      <span className="mt-2 flex items-start gap-2 font-medium">
                        <CircleCheck className="mt-0.5 size-5 flex-none text-brand-text" />
                        {l.fixes}
                      </span>
                    )}
                  </span>
                </label>
              </li>
            );
          })}
        </ul>
      </div>
      <div className="rounded-3xl bg-white p-7 shadow-[0_20px_50px_-30px_rgb(0_0_0/.5)] md:sticky md:top-6">
        <span className="text-lg font-semibold">Total</span>
        {total === null && monthly === null && <strong className={big}>{on.length ? "On Request" : usd(0)}</strong>}
        {total !== null && (total > 0 || monthly === null) && (
          <p className="m-0">
            <strong className={big}>{usd(total)}</strong>
            {monthly !== null && <span className="text-lg text-muted-foreground">Once</span>}
          </p>
        )}
        {monthly !== null && (
          <p className="mt-3 mb-0 first-of-type:mt-0">
            <strong className={big}>{usd(monthly)}</strong>
            <span className="text-lg text-muted-foreground">Every month</span>
          </p>
        )}
        {(total !== null || monthly !== null) && onRequest && <p className="mt-1 mb-0 text-muted-foreground">Plus the parts priced on request</p>}
        <p className="mt-4 mb-0 text-lg empty:hidden" aria-live="polite">
          {!on.length ? (
            "Switch on at least one part to go ahead."
          ) : week && capacity ? (
            <>
              At{" "}
              <strong>
                {filled} more {filled === 1 ? capacity.unit.one : capacity.unit.many} a week
              </strong>
              , that work {monthly ? "covers the monthly price and adds up to the one-time price" : "adds up to this price"} in{" "}
              <strong className="text-brand-text">week {week}</strong>.
            </>
          ) : month && capacity ? (
            <>
              {filled} more {filled === 1 ? capacity.unit.one : capacity.unit.many} a week would bring in about <strong className="text-brand-text">{usd(month)} a month</strong>.
            </>
          ) : null}
        </p>
        {(week || month) && capacity && (
          <>
            {week && week <= WEEKS && (
              <>
                <div aria-hidden="true" className="mt-4 grid grid-cols-13 gap-1">
                  {Array.from({ length: WEEKS }, (_, i) => (
                    <span key={i} className={`h-6 rounded-[4px] transition-colors duration-300 ${i + 1 < week ? "bg-border" : i + 1 === week ? "bg-brand" : "bg-hot"}`} />
                  ))}
                </div>
                <span className="mt-1.5 flex justify-between text-sm text-muted-foreground">
                  <span>Week 1</span>
                  <span>Week {WEEKS}</span>
                </span>
              </>
            )}
            <p className="mt-3 mb-0 text-sm text-muted-foreground">
              {usd(capacity.worth!)} for each {capacity.unit.one}, before your costs. This is arithmetic on your numbers, not a promise.
            </p>
          </>
        )}
        {!done && (
          <Button asChild className="mt-6 h-13 w-full text-base font-bold">
            <a href="#accept">Go With This</a>
          </Button>
        )}
      </div>
    </div>
  );
}
