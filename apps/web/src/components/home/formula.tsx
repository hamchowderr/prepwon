import { cn } from "@/lib/utils";
import type { Industry } from "./industries";
import { IndustryPicker, PerIndustry } from "./picker";

const NAMES = ["Leads", "Conversion", "Average sale", "Transactions", "Margin"];

const CARD = "flex flex-col gap-[18px] rounded-[16px] [border:1px_solid_rgba(241,236,246,.10)] bg-[rgba(255,255,255,.02)] p-[22px]";
const BAR_HEIGHTS = [88, 72, 100, 64, 80];

/** Three cards under the formula: compounding, the weak link, and where the numbers come from. */
function FormulaNotes({ ind }: { ind: Industry }) {
  const leads = ind.call.metrics[0]?.value ?? "";
  const weakIndex = ind.call.metrics.findIndex((m) => m.weak);
  return (
    <div className="grid gap-[12px] md:grid-cols-3">
      <div className={CARD}>
        <div aria-hidden="true" className="flex h-[64px] items-center gap-[5px]">
          {NAMES.map((n) => (
            <span
              key={n}
              className="min-w-0 flex-1 rounded-[8px] [border:1px_solid_rgba(241,236,246,.14)] p-[6px_0] text-center font-mono text-[11px] text-[#c9c3d8]"
            >
              +10%
            </span>
          ))}
          <span className="ml-[6px] flex-none font-serif text-[30px] leading-[1] tracking-[-0.03em] text-[#f2b89a]">+61%</span>
        </div>
        <div>
          <h3 className="m-0 text-[18px] font-semibold">Small gains multiply</h3>
          <p className="m-[6px_0_0] text-[14.5px] leading-[1.55] text-[#9a96aa]">
            Raise all five numbers by 10% and profit grows by 61%.
          </p>
        </div>
      </div>
      <div className={CARD}>
        <div aria-hidden="true" className="flex h-[64px] items-end gap-[10px]">
          {NAMES.map((n, i) => (
            <span
              key={n}
              className={cn("w-[22px] flex-none rounded-[5px]", i === weakIndex ? "bg-[#fdcc5c]" : "bg-[rgba(241,236,246,.16)]")}
              style={{ height: i === weakIndex ? "28%" : `${BAR_HEIGHTS[i]}%` }}
            />
          ))}
        </div>
        <div>
          <h3 className="m-0 text-[18px] font-semibold">Fix the weakest one first</h3>
          <p className="m-[6px_0_0] text-[14.5px] leading-[1.55] text-[#9a96aa]">
            The numbers multiply, so one weak number holds back the other four. That is usually the
            easiest gain.
          </p>
        </div>
      </div>
      <div className={CARD}>
        <div aria-hidden="true" className="flex h-[64px] items-center gap-[10px]">
          <span className="min-w-0 rounded-[12px_12px_12px_4px] bg-[#f3efe7] p-[8px_12px] text-[13px] leading-[1.35] text-[#1e2033]">
            &ldquo;About {leads} new leads a month.&rdquo;
          </span>
          <span className="text-[#9a96aa]">→</span>
          <span className="flex flex-none flex-col rounded-[8px] [border:1px_solid_rgba(241,236,246,.14)] p-[6px_10px]">
            <span className="ml text-[10px]">Leads</span>
            <span className="font-serif text-[22px] leading-[1.1]">{leads}</span>
          </span>
        </div>
        <div>
          <h3 className="m-0 text-[18px] font-semibold">Filled in from the call</h3>
          <p className="m-[6px_0_0] text-[14.5px] leading-[1.55] text-[#9a96aa]">
            Prepwon picks out each figure as {ind.firstName} says it, so the math uses their real
            numbers.
          </p>
        </div>
      </div>
    </div>
  );
}

function Operator({ sign }: { sign: string }) {
  return (
    <span aria-hidden="true" className="hidden self-center font-serif text-[30px] text-[#9a96aa] lg:block">
      {sign}
    </span>
  );
}

/** "Built on the profit formula": the five numbers multiplied, the weakest one lit. */
export function Formula() {
  return (
    <section className="[border-top:1px_solid_rgba(241,236,246,.10)] [border-bottom:1px_solid_rgba(241,236,246,.10)] bg-[radial-gradient(60%_80%_at_80%_50%,rgba(59,66,109,.35),transparent)] p-[120px_0]">
      <div className="w flex flex-col gap-[40px]">
        <div className="flex flex-wrap items-end justify-between gap-[32px]">
          <h2 className="h2">
            Built on the profit formula.
            <br />
            <span>Five numbers every business runs on.</span>
          </h2>
          <p className="m-0 max-w-[400px] text-[16px] leading-[1.6] text-[#9a96aa]">
            Every call fills in the same five numbers. The weakest one is where the money is, and every
            estimate you show is worked out with this formula, the same way every time.
          </p>
        </div>
        <PerIndustry>
          {(ind) => (
            <div className="grid grid-cols-2 items-stretch gap-[12px] sm:grid-cols-3 lg:grid-cols-[repeat(5,minmax(0,1fr)_auto)_minmax(0,.9fr)]">
              {ind.call.metrics.map((m, i) => (
                <div key={m.label} className="contents">
                  <div
                    className={cn(
                      "fx flex min-w-0 flex-col gap-[6px] rounded-[16px] p-[18px]",
                      m.weak
                        ? "[border:1px_solid_rgba(253,204,92,.55)] bg-[rgba(253,204,92,.07)]"
                        : "[border:1px_solid_rgba(241,236,246,.10)] bg-[rgba(255,255,255,.02)]",
                    )}
                    style={{ animationDelay: `${(i * 0.35).toFixed(2)}s` }}
                  >
                    <span className={cn("ml text-[10.5px] whitespace-nowrap", m.weak && "text-[#fdcc5c]")}>
                      {NAMES[i]}
                    </span>
                    <span className="font-serif text-[40px] leading-[1] tracking-[-0.04em]">{m.value}</span>
                    <span className={cn("text-[13px]", m.weak ? "text-[#fdcc5c]" : "text-[#9a96aa]")}>
                      {ind.formulaNotes[i]}
                    </span>
                  </div>
                  <Operator sign={i < 4 ? "×" : "="} />
                </div>
              ))}
              <div
                className="fx flex flex-col justify-center gap-[6px] rounded-[16px] bg-[linear-gradient(160deg,#f2b89a,#e9a07f)] p-[18px] text-[#1e2033]"
                style={{ animationDelay: "1.75s" }}
              >
                <span className="ml text-[10.5px] text-[#1e2033]">Result</span>
                <span className="font-serif text-[40px] leading-[1] tracking-[-0.04em]">Profit</span>
              </div>
            </div>
          )}
        </PerIndustry>
        <PerIndustry>{(ind) => <FormulaNotes ind={ind} />}</PerIndustry>
        <IndustryPicker label="Sample numbers for:" />
      </div>
    </section>
  );
}
