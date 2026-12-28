import type { Report, ReportFact } from "@prepwon/domain";

export type FactGroupId = "company" | "found" | "website" | "reviews" | "tools";

export interface FactGroup {
  id: FactGroupId;
  title: string;
  facts: ReportFact[];
  /** Labels of what the research looked for and did not find. */
  missing: string[];
}

/** The boxes, in the order every report shows them, whatever the industry, and the report fields in each. */
const GROUPS: { id: FactGroupId; title: string; fields: string[] }[] = [
  { id: "company", title: "The Company", fields: ["services", "target_customers", "location", "years_in_business", "hiring"] },
  { id: "found", title: "Getting Found", fields: ["search_rankings", "map_pack", "google_ads", "runs_ads", "profile_upkeep", "services_not_promoted"] },
  { id: "website", title: "Website And Booking", fields: ["website", "clear_next_step", "how_customers_buy", "booking_tool", "site_links", "site_speed", "prices_payment"] },
  { id: "reviews", title: "Reviews", fields: ["rating", "review_themes", "owner_replies", "reviews_on_site"] },
  { id: "tools", title: "Tools And Follow-Up", fields: ["tools_used", "reply_speed", "lead_tracking"] },
];

/**
 * What the research read, by category. A field with no category (an older report's) goes with the company, so nothing is
 * dropped. A box is left out only when the report has nothing to say about it.
 */
export function factGroups(report: Pick<Report, "facts" | "notFound" | "openQuestions">): FactGroup[] {
  const groupOf = (field: string | undefined): FactGroupId => GROUPS.find((g) => field && g.fields.includes(field))?.id ?? "company";
  const place = (g: (typeof GROUPS)[number], field: string) => (g.fields.indexOf(field) + 1 || g.fields.length + 1);
  // The description and the industry head the section and have no box; the usual problems are asked as questions.
  const facts = report.facts.filter((f) => f.field !== "company_description" && f.field !== "industry");
  const missing = report.notFound.map((label) => ({ label, field: report.openQuestions?.find((q) => q.label === label)?.field })).filter((m) => m.field !== "industry_problems" && m.field !== "company_description");
  return GROUPS.map((g) => ({
    id: g.id,
    title: g.title,
    facts: facts.filter((f) => groupOf(f.field) === g.id).sort((a, b) => place(g, a.field) - place(g, b.field)),
    missing: missing.filter((m) => groupOf(m.field) === g.id).map((m) => m.label),
  })).filter((g) => g.facts.length > 0 || g.missing.length > 0);
}
