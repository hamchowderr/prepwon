import type { NumberKey } from "@prepwon/domain";
import { CATEGORY_COLORS, CATEGORY_NAMES, categoryOf } from "@/lib/levers";
import { cn } from "@/lib/utils";

/** What a service or number is about (Leads, Conversion…), in that category's colour. */
export function CategoryTag({ of, className }: { of: NumberKey; className?: string }) {
  const category = categoryOf(of);
  return (
    <span
      data-category={category}
      className={cn("inline-flex items-center rounded-full px-2 py-0.5 text-xs font-bold whitespace-nowrap", CATEGORY_COLORS[category].tag, className)}
    >
      {CATEGORY_NAMES[category]}
    </span>
  );
}
