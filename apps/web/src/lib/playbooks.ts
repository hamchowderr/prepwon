import type { OrgPlaybook, OrgService } from "@prepwon/db";
import { amountsText, type Lever, PLAYBOOK_TEMPLATES, type PlaybookValues, SERVICE_TEMPLATES } from "@prepwon/domain";
import { CATEGORY_ORDER } from "@/lib/levers";

const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const count = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 });

/** "$1,500 + $497/mo", or "Set A Price" when the org hasn't set one. */
export function priceLabel(service: Pick<OrgService, "price" | "monthly">): string {
  return amountsText(service, "Set A Price");
}

/** An industry's usual numbers, each with its label. The library keeps leads per year. */
export function usualNumbers(v: PlaybookValues): { category: Lever; label: string; value: string }[] {
  return [
    { category: "leads", label: "Leads A Year", value: count.format(v.leads) },
    { category: "conv", label: "Close Rate", value: `${Math.round(v.conv * 100)}%` },
    { category: "sale", label: "Average Sale", value: money.format(v.sale) },
  ];
}

/** Services with the same category side by side, in the categories' order. */
export function byCategory<T extends { lever: Lever }>(services: T[]): T[] {
  return [...services].sort((a, b) => CATEGORY_ORDER.indexOf(a.lever) - CATEGORY_ORDER.indexOf(b.lever));
}

/** The kinds of business an industry covers: "Covers Home Cleaning, Commercial Cleaning". */
export function kindsLine(variants: { name: string }[]): string {
  return `Covers ${variants.map((v) => v.name).join(", ")}`;
}

/** Industries by name, so one is easy to find. */
export function byName<T extends { name: string }>(items: T[]): T[] {
  return [...items].sort((a, b) => a.name.localeCompare(b.name));
}

/** Every shared service and industry, in the page's order, marked when the org already has it. */
export function library(services: Pick<OrgService, "templateId">[], playbooks: Pick<OrgPlaybook, "templateId">[]) {
  const hasService = new Set(services.map((s) => s.templateId));
  const hasPlaybook = new Set(playbooks.map((p) => p.templateId));
  return {
    services: byCategory(SERVICE_TEMPLATES).map(({ id, name, lever, does }) => ({ id, name, lever, does, added: hasService.has(id) })),
    playbooks: byName(PLAYBOOK_TEMPLATES).map(({ id, name }) => ({ id, name, added: hasPlaybook.has(id) })),
  };
}

const WIDE = ["", "col-span-2"];
const WIDE_4 = ["sm:col-span-1", "sm:col-span-4", "sm:col-span-3", "sm:col-span-2"];

/** Widens the last item of a grid (2 across on phones, 4 from `sm`) so its last row is always full. */
export function fillLastRow(index: number, total: number): string {
  if (index !== total - 1) return "";
  return [WIDE[total % 2], WIDE_4[total % 4]].filter(Boolean).join(" ");
}
