import { cn } from "@/lib/utils";
import { IndustryPicker, PerIndustry } from "./picker";

const NAMES = ["Leads", "Conversion", "Average sale", "Transactions", "Margin"];

const NOTES = [
  {
    title: "+10% each",
    body: "Raise all five by a tenth and profit grows by 61% (1.1 × 1.1 × 1.1 × 1.1 × 1.1 = 1.61).",
  },
  {
    title: "One weak link",
    body: "Because the numbers multiply, a weak one drags down the other four. That is usually where the easiest gain is.",
  },
  {
    title: "Their numbers",
    body: "Prepwon listens for the figures the prospect gives you and fills them in. It never guesses them.",
  },
];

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
        <div className="grid gap-[32px] [border-top:1px_solid_rgba(241,236,246,.10)] pt-[28px] md:grid-cols-3">
          {NOTES.map((note) => (
            <div key={note.title}>
              <span className="font-serif text-[34px] tracking-[-0.03em]">{note.title}</span>
              <p className="m-[6px_0_0] text-[14.5px] leading-[1.55] text-[#9a96aa]">{note.body}</p>
            </div>
          ))}
        </div>
        <IndustryPicker label="Sample numbers for:" />
      </div>
    </section>
  );
}
