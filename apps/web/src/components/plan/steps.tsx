import type { ProspectBlocks } from "@prepwon/domain";
import { COLUMNS, columnsFor } from "@/lib/plan-layout";

/** What happens after they say yes, in order, across the whole page. */
export function Steps({ steps }: { steps: NonNullable<ProspectBlocks["steps"]> }) {
  const columns = columnsFor(steps.map((s) => s.detail));
  const rows = columns === 1;
  return (
    <ol className={`mt-6 mb-0 grid list-none gap-x-8 gap-y-6 p-0 text-lg ${COLUMNS[columns]}`}>
      {steps.map((s, i) => (
        <li key={s.title} className={`min-w-0 border-t-2 border-primary-foreground/25 pt-4 ${rows ? "flex gap-4" : ""}`}>
          <span aria-hidden="true" className={`grid size-9 flex-none place-items-center rounded-full bg-hot font-bold text-hot-ink ${rows ? "" : "mb-3"}`}>
            {i + 1}
          </span>
          <span className="block min-w-0 break-words">
            <strong className="block text-xl">{s.title}</strong>
            <span className="text-brand-soft">
              {s.when && <span className="font-semibold text-primary-foreground">{s.when.charAt(0).toUpperCase() + s.when.slice(1)}. </span>}
              {s.detail}
            </span>
          </span>
        </li>
      ))}
    </ol>
  );
}
