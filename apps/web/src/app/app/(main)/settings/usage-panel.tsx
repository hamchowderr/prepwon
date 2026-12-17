import { Panel, PanelHead } from "@/components/app/parts";
import { Progress } from "@/components/ui/progress";
import { USAGE_LABELS, type UsageView, usageLine } from "@/lib/server/usage";
import { cn } from "@/lib/utils";

const day = new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", timeZone: "UTC" });

/** What the company used this month of the notetaker, reports and AI, against its monthly caps. */
export function UsagePanel({ usage }: { usage: UsageView }) {
  const resets = day.format(new Date(`${usage.resetsOn}T00:00:00Z`));
  return (
    <Panel>
      <PanelHead title="This Month's Use" aside={`Resets ${resets}`} />
      <ul aria-label="This Month's Use" className="m-0 flex list-none flex-col gap-4 px-5 pb-5">
        {usage.items.map((item) => {
          const line = usageLine(item);
          const label = USAGE_LABELS[item.kind];
          return (
            <li key={item.kind} className="flex flex-col gap-1.5">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
                <span className="font-semibold text-pw-ink">{label}</span>
                <span className={cn("tabular-nums", line.full ? "font-semibold text-pw-warn" : "text-pw-ink3")}>
                  {line.text}
                </span>
              </div>
              {line.share !== null && (
                // shadcn's Progress does not pass value on to Radix's root (shadcn-ui/ui#11904, fix in #12555),
                // so the bar's reading for screen readers is given here.
                <Progress
                  aria-label={label}
                  aria-valuenow={Math.round(line.share * 100)}
                  aria-valuetext={line.text}
                  value={Math.round(line.share * 100)}
                  className={cn(
                    "h-2 bg-pw-line",
                    line.full ? "[&>[data-slot=progress-indicator]]:bg-pw-warn" : "[&>[data-slot=progress-indicator]]:bg-pw-accent",
                  )}
                />
              )}
              {line.full && (
                <p className="m-0 text-xs text-pw-warn">
                  Used up. This pauses until {resets}.
                </p>
              )}
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}
