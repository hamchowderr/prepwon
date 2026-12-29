import { lineText, monthlyOf, type OptionKey, type PriceLine, runningText, type SecondOption, totalOf } from "@prepwon/domain";
import { Check } from "lucide-react";
import { H, usd } from "@/components/plan/parts";
import { TrialTerms } from "@/components/plan/trial-terms";
import { Button } from "@/components/ui/button";
import { waysBeside } from "@/lib/plan-layout";

/** Two ways to start side by side, each whole with its own prices. Picking one takes the prospect to accepting it. */
export function TwoWays({ lines, second, intro, picked, onPick }: { lines: PriceLine[]; second: SecondOption; intro: string | null; picked: OptionKey | null; onPick: (option: OptionKey) => void }) {
  const ways: { key: OptionKey; name: string; lines: PriceLine[] }[] = [
    { key: "first", name: second.names[0], lines },
    { key: "second", name: second.names[1], lines: second.lines },
  ];
  // Side by side when both hold about as much. Otherwise one card would be half blank, so each gets the whole row.
  const beside = waysBeside(lines, second.lines);
  return (
    <>
      <H>Choose How To Start</H>
      {intro && <p className="mt-3 mb-0 text-lg whitespace-pre-line text-muted-foreground">{intro}</p>}
      <div className={`mt-8 grid grid-cols-1 gap-6 ${beside ? "md:grid-cols-2" : ""}`}>
        {ways.map((way) => {
          const is = picked === way.key;
          return (
            <section
              key={way.key}
              aria-label={way.name}
              className={`flex min-w-0 flex-col rounded-3xl border-3 bg-white p-6 shadow-[0_20px_50px_-30px_rgb(0_0_0/.5)] md:p-8 ${is ? "border-brand" : "border-transparent"}`}
            >
              <div className={beside ? "" : "md:flex md:items-end md:justify-between md:gap-8"}>
                <h3 className="m-0 text-2xl font-bold break-words">{way.name}</h3>
                <Price lines={way.lines} />
              </div>
              <ul className="mt-5 mb-6 list-none p-0">
                {way.lines.map((l) => (
                  <li key={l.serviceId} className="border-t-2 py-4">
                    <span className="flex flex-wrap items-baseline justify-between gap-x-4">
                      <strong className="text-lg">{l.name}</strong>
                      <span className="font-bold tabular-nums">{lineText(l, "Price On Request")}</span>
                    </span>
                    {l.does && <span className="mt-1 block text-muted-foreground">{l.does}</span>}
                    <TrialTerms line={l} className={`text-muted-foreground ${beside ? "" : "md:grid md:grid-cols-2 md:gap-x-12"}`} />
                    {runningText(l) && <span className="mt-1 block text-muted-foreground">{runningText(l)}</span>}
                  </li>
                ))}
              </ul>
              <Button asChild variant={is ? "default" : "outline"} className="mt-auto h-13 w-full text-base font-bold">
                <a href="#accept" onClick={() => onPick(way.key)} aria-current={is || undefined}>
                  {is && <Check aria-hidden="true" className="size-5" />}
                  {is ? "You Picked This" : "Start With This"}
                </a>
              </Button>
            </section>
          );
        })}
      </div>
    </>
  );
}

/** What one way comes to: paid once and paid every month, side by side and never summed. */
function Price({ lines }: { lines: PriceLine[] }) {
  const total = totalOf(lines);
  const monthly = monthlyOf(lines);
  const amounts = [...(total !== null && (total > 0 || monthly === null) ? [[usd(total), "Once"]] : []), ...(monthly !== null ? [[usd(monthly), "Every month"]] : [])];
  return (
    <div className="mt-3 flex flex-wrap gap-x-8 gap-y-2">
      {amounts.map(([amount, when]) => (
        <p key={when} className="m-0">
          <strong className="block text-4xl font-extrabold tracking-tight tabular-nums">{amount}</strong>
          <span className="text-muted-foreground">{when}</span>
        </p>
      ))}
      {!amounts.length && <strong className="text-4xl font-extrabold tracking-tight">On Request</strong>}
    </div>
  );
}
