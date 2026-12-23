import type { OrgPlaybook, OrgService } from "@prepwon/db";
import { PLAYBOOK_TEMPLATES, amountsText, type PlaybookValues, SERVICE_TEMPLATES } from "@prepwon/domain";

const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const count = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 });

/** "$1,500 + $497/mo", or "Set A Price" when the org hasn't set one. */
export function priceLabel(service: Pick<OrgService, "price" | "monthly">): string {
  return amountsText(service, "Set A Price");
}

/** An industry's usual numbers in one line: "1,080 Leads · 23% Close · $16,500 Sale". */
export function numbersLine(v: PlaybookValues): string {
  return `${count.format(v.leads)} Leads · ${Math.round(v.conv * 100)}% Close · ${money.format(v.sale)} Sale`;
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
