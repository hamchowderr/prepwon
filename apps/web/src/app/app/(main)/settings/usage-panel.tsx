import { Panel, PanelHead } from "@/components/app/parts";
import { Progress } from "@/components/ui/progress";
import { USAGE_LABELS, type UsageView, usageLine } from "@/lib/server/usage";
import { cn } from "@/lib/utils";

/** One chart colour per meter, in order (Customize, Chart Colors). Written out so Tailwind keeps each class. */
const METER = [
  "[&>[data-slot=progress-indicator]]:bg-chart-1",
  "[&>[data-slot=progress-indicator]]:bg-chart-2",
  "[&>[data-slot=progress-indicator]]:bg-chart-3",
  "[&>[data-slot=progress-indicator]]:bg-chart-4",
  "[&>[data-slot=progress-indicator]]:bg-chart-5",
];

/** What the company used this month of the notetaker, reports and AI, against its monthly caps. */
export function UsagePanel({ usage }: { usage: UsageView }) {
  return (
    <Panel className="flex flex-col">
      <PanelHead title="This Month's Use" aside={`Resets ${usage.resetsOn}`} />
      <ul aria-label="This Month's Use" className="m-0 flex flex-1 list-none flex-col justify-between gap-4 px-4 pb-5 sm:px-5">
        {usage.items.map((item, index) => {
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
                    line.full ? "[&>[data-slot=progress-indicator]]:bg-pw-warn" : METER[index % METER.length],
                  )}
                />
              )}
              {line.full && (
                <p className="m-0 text-xs text-pw-warn">
                  Used up. This pauses until {usage.resetsOn}.
                </p>
              )}
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}
