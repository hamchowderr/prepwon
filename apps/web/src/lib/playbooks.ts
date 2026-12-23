import type { OrgPlaybook, OrgService } from "@prepwon/db";
import { type Lever, PLAYBOOK_TEMPLATES, type PlaybookValues, SERVICE_TEMPLATES } from "@prepwon/domain";
import { LEVER_NAMES } from "@/lib/levers";

const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const count = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 });

/** "$1,500", or "Set A Price" when the org hasn't set one. */
export function priceLabel(price: number | null): string {
  return price === null ? "Set A Price" : money.format(price);
}

/** An industry's usual numbers, each with its label. The library keeps leads per year. */
export function usualNumbers(v: PlaybookValues): { label: string; value: string }[] {
  return [
    { label: "Leads A Year", value: count.format(v.leads) },
    { label: "Close Rate", value: `${Math.round(v.conv * 100)}%` },
    { label: "Average Sale", value: money.format(v.sale) },
  ];
}

/** What a service does for the client's numbers: "Improves Conversion". */
export function improvesLine(lever: Lever): string {
  return lever === "margin" ? "Keeps More Of Each Sale" : `Improves ${LEVER_NAMES[lever]}`;
}

/** The kinds of business an industry covers: "Covers Home Cleaning, Commercial Cleaning". */
export function kindsLine(variants: { name: string }[]): string {
  return `Covers ${variants.map((v) => v.name).join(", ")}`;
}

/** The shared services and industries the org hasn't added yet, in the library's order. */
export function libraryLeft(services: Pick<OrgService, "templateId">[], playbooks: Pick<OrgPlaybook, "templateId">[]) {
  const hasService = new Set(services.map((s) => s.templateId));
  const hasPlaybook = new Set(playbooks.map((p) => p.templateId));
  return {
    services: SERVICE_TEMPLATES.filter((t) => !hasService.has(t.id)),
    playbooks: PLAYBOOK_TEMPLATES.filter((t) => !hasPlaybook.has(t.id)),
  };
}

const WIDE = ["", "col-span-2"];
const WIDE_4 = ["sm:col-span-1", "sm:col-span-4", "sm:col-span-3", "sm:col-span-2"];

/** Widens the last item of a grid (2 across on phones, 4 from `sm`) so its last row is always full. */
export function fillLastRow(index: number, total: number): string {
  if (index !== total - 1) return "";
  return [WIDE[total % 2], WIDE_4[total % 4]].filter(Boolean).join(" ");
}
