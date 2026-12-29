import { BASE_INFO, type CapacityKey, type CapacityUnit, FUNNEL_STAGES, type FunnelKey, LEVER_INFO, type Lever, money, type NumberKey, percent, type SaidPeriod, type WorkKey, type WorksheetKey } from "@prepwon/domain";

/** Lever names as the app shows them. */
export const LEVER_NAMES: Record<Lever, string> = {
  leads: "Leads",
  conv: "Conversion",
  tx: "Repeat Purchases",
  sale: "Average Sale",
  margin: LEVER_INFO.margin.name,
};

/** Every number an owner may say, as the app shows it. */
export const NUMBER_NAMES: Record<NumberKey, string> = {
  ...LEVER_NAMES,
  existing: BASE_INFO.existing.name,
  stay: BASE_INFO.stay.name,
};

/** An enquiry's way to a sale, as the app shows it. */
export const FUNNEL_NAMES: Record<Exclude<FunnelKey, "urgency"> | "enquiries", string> = {
  enquiries: "Enquiries",
  workdays: "Days Open",
  reached: "Hear Back",
  booked: "Book",
  showed: "Show Up",
  closed: "Buy",
  contacts: "Old Contacts",
};

/** One number from the funnel, the way it was said: "10 A Day", "30%". */
export function funnelText({ key, value, per }: { key: keyof typeof FUNNEL_NAMES; value: number | null; per: SaidPeriod | null }): string {
  if (value === null) return "?";
  if (key === "enquiries") return `${value.toLocaleString("en-US")} A ${title(per ?? "year")}`;
  if (key === "workdays") return `${value} A Week`;
  return key === "contacts" ? value.toLocaleString("en-US") : percent(value);
}

/** The parts of what work done by hand costs, as the app shows them. */
export const WORK_NAMES: Record<WorkKey, string> = {
  people: "People",
  hours: "Hours A Week Each",
  teamHours: "Hours A Week",
  hourly: "Cost Of An Hour",
  rework: "Hours A Week Fixing Mistakes",
  tools: "Tools",
};

export function workText({ key, value, per }: { key: WorkKey; value: number; per: SaidPeriod | null }): string {
  if (key === "tools") return `${money(value)} A ${title(per ?? "month")}`;
  return key === "hourly" ? money(value) : value.toLocaleString("en-US");
}

/** Short category names for tags. */
export const CATEGORY_NAMES: Record<Lever, string> = { ...LEVER_NAMES, margin: "Kept From Each Sale" };

/** The order categories are listed in. */
export const CATEGORY_ORDER: Lever[] = ["leads", "conv", "tx", "sale", "margin"];

/** One colour per category, the same on every page: a filled tag, plain text, and a bar or dot. */
export const CATEGORY_COLORS: Record<Lever, { tag: string; text: string; fill: string }> = {
  leads: { tag: "bg-sky-500/15 text-sky-800 dark:text-sky-300", text: "text-sky-800 dark:text-sky-300", fill: "bg-sky-500" },
  conv: { tag: "bg-violet-500/15 text-violet-800 dark:text-violet-300", text: "text-violet-800 dark:text-violet-300", fill: "bg-violet-500" },
  tx: { tag: "bg-emerald-500/15 text-emerald-800 dark:text-emerald-300", text: "text-emerald-800 dark:text-emerald-300", fill: "bg-emerald-500" },
  sale: { tag: "bg-amber-500/15 text-amber-800 dark:text-amber-300", text: "text-amber-800 dark:text-amber-300", fill: "bg-amber-500" },
  margin: { tag: "bg-pink-500/15 text-pink-800 dark:text-pink-300", text: "text-pink-800 dark:text-pink-300", fill: "bg-pink-500" },
};

/** The category a number belongs to: existing customers and how long they stay count as repeat purchases. */
export function categoryOf(key: NumberKey): Lever {
  return key === "existing" || key === "stay" ? "tx" : key;
}

/** The category of a worksheet's row: each stage an enquiry goes through is part of conversion. */
export const rowCategory = (key: WorksheetKey): Lever => ((FUNNEL_STAGES as readonly string[]).includes(key) ? "conv" : categoryOf(key as NumberKey));

const title = (s: string) => s.replace(/\b[a-z]/g, (c) => c.toUpperCase());

/** A capacity number's name in the industry's own unit: "Roofs A Week When Full". */
export function capacityName(key: CapacityKey, unit: CapacityUnit): string {
  const many = title(unit.many);
  const when = unit.per === "week" ? " A Week" : "";
  return { room: `${many}${when} When Full`, empty: `${many}${when} Still Open`, worth: `One ${title(unit.one)} Brings In` }[key];
}
