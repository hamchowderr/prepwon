import type { CapacityKey, NumberKey } from "@prepwon/domain";
import { Banknote, CalendarPlus, Funnel, Gauge, History, Hourglass, type LucideIcon, PiggyBank, Repeat, Tag, UserPlus, Users } from "lucide-react";
import { CATEGORY_COLORS, categoryOf } from "@/lib/levers";
import { cn } from "@/lib/utils";

export type IconKey = NumberKey | CapacityKey | "past";

/** The picture for each number on the call. */
export const NUMBER_ICONS: Record<IconKey, LucideIcon> = {
  leads: UserPlus,
  conv: Funnel,
  tx: Repeat,
  sale: Tag,
  margin: PiggyBank,
  existing: Users,
  stay: Hourglass,
  past: History,
  room: Gauge,
  empty: CalendarPlus,
  worth: Banknote,
};

const ROOM = "bg-orange-500/15 text-orange-800 dark:text-orange-300";

/** Its colour is its category's, as on every page. Room for more work has its own. */
export function iconColor(key: IconKey): string {
  if (key === "room" || key === "empty" || key === "worth") return ROOM;
  return CATEGORY_COLORS[key === "past" ? "tx" : categoryOf(key)].tag;
}

/** The coloured square at the start of a number's row. The name beside it says the same, so screen readers skip it. */
export function NumberIcon({ of, small = false }: { of: IconKey; small?: boolean }) {
  const Icon = NUMBER_ICONS[of];
  return (
    <span className={cn("inline-flex flex-none items-center justify-center", small ? "size-5 rounded-pw-6" : "size-8 rounded-pw-8", iconColor(of))} data-icon={of} aria-hidden="true">
      <Icon className={small ? "size-3" : "size-4"} />
    </span>
  );
}
