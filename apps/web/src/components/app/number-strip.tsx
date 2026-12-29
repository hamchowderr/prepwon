import { type IconKey, NumberIcon } from "@/components/app/number-icon";
import { Chip } from "@/components/app/parts";
import { cn } from "@/lib/utils";

export type StripCell = { key: string; icon?: IconKey; name: string; value: string | null; said?: boolean };

/** A few numbers side by side: what each is, its value, and whether they said it. A cell is as wide as its value needs, and up to five stay on one row. */
export function NumberStrip({ cells, ...list }: { cells: StripCell[] } & React.ComponentProps<"ul">) {
  return (
    <ul className={cn("m-0 flex list-none gap-px bg-pw-line p-0", cells.length > 5 && "flex-wrap")} {...list}>
      {cells.map((c) => (
        <li key={c.key} className="flex flex-[1_1_auto] flex-col justify-between gap-0.5 bg-pw-surface px-2 py-1.5">
          <span className="flex items-center gap-1.5 text-xs leading-tight text-pw-ink2">
            {c.icon && <NumberIcon of={c.icon} small />}
            <span className="min-w-0 text-balance">{c.name}</span>
          </span>
          <span className="flex items-center gap-x-1.5">
            {c.value !== null && <span className="font-serif text-base leading-tight whitespace-nowrap text-pw-ink tabular-nums">{c.value}</span>}
            {(c.value === null || c.said !== undefined) && <Chip className="px-1.5" tone={c.value !== null && c.said ? "accent" : "plain"}>{c.value === null ? "Ask" : c.said ? "Said" : "Est"}</Chip>}
          </span>
        </li>
      ))}
    </ul>
  );
}
