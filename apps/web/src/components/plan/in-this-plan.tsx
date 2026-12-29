import type { PriceLine, SecondOption } from "@prepwon/domain";
import { Check } from "lucide-react";
import { paper } from "@/components/plan/pictured";

/** The most rows on the sheet. */
const ROWS = 5;

/** The plan as a sheet with its parts ticked, for the first screen when the call gave no number to draw. */
export function InThisPlan({ lines, second }: { lines: PriceLine[]; second?: SecondOption }) {
  const names = second ? second.names : lines.map((l) => l.name);
  const shown = names.slice(0, names.length > ROWS ? ROWS - 1 : ROWS);
  return (
    <section aria-label="In This Plan" className={`p-6 text-foreground md:p-8 ${paper}`}>
      <strong className="block text-lg">{second ? "Two Ways To Start" : "In This Plan"}</strong>
      <ul className="mt-4 mb-0 list-none p-0">
        {shown.map((name) => (
          <li key={name} className="flex items-center gap-4 border-t-2 py-3 text-lg font-semibold last:pb-0">
            <span aria-hidden="true" className="grid size-9 flex-none place-items-center rounded-lg bg-brand text-primary-foreground">
              <Check className="size-5" />
            </span>
            <span className="min-w-0 break-words">{name}</span>
          </li>
        ))}
        {names.length > shown.length && <li className="border-t-2 pt-3 text-muted-foreground">And {names.length - shown.length} More</li>}
      </ul>
    </section>
  );
}
