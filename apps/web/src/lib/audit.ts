import { type AuditFinding, type AuditInputs, type AuditPage, type AuditPeriod, auditInputProblem, type ContactCounts, countContacts, type PageLook, weeksToCover, wonBack } from "@prepwon/domain";
import Papa from "papaparse";

/** A booking's lead leak audit as the API server returns it to the rep. */
export type RepAudit = {
  audit: {
    inputs: AuditInputs;
    page: AuditPage;
    /** Every finding, the ones taken off the page included. */
    findings: AuditFinding[];
    /** The numbers the owner said on the call. */
    heard: Record<"rate" | "sale", { value: number; quote: string } | null>;
    publishedAt: string | null;
    /** Whether the shared page is behind this one. */
    changed: boolean;
  } | null;
  url: string | null;
};

/** What the owner's page receives. */
export type PublicAudit = { page: AuditPage; look?: PageLook | null };

/** The rep's form: numbers as typed, with the rate as a percent. */
export type AuditForm = {
  from: "none" | "log" | "test";
  agreed: boolean;
  period: AuditPeriod;
  total: string;
  missed: string;
  slow: string;
  quiet: string;
  rate: string;
  sale: string;
  contacts: ContactCounts | null;
  serviceId: string | null;
  leakId: string | null;
  removed: string[];
};

const text = (n: number | null | undefined) => (n == null ? "" : String(n));

export function toAuditForm({ phone, quiet, rate, sale, contacts, serviceId, leakId, removed }: AuditInputs): AuditForm {
  return {
    from: phone?.from ?? "none",
    agreed: phone?.agreed ?? false,
    period: phone?.period ?? "week",
    total: text(phone?.total),
    missed: text(phone?.missed),
    slow: text(phone?.slow),
    quiet: text(quiet),
    rate: text(rate === null ? null : Math.round(rate * 1000) / 10),
    sale: text(sale),
    contacts,
    serviceId,
    leakId,
    removed,
  };
}

/** The form as the server takes it, or what is wrong with it in words for the rep. */
export function fromAuditForm(f: AuditForm): { inputs: AuditInputs } | { problem: string } {
  const bad: string[] = [];
  const read = (value: string, name: string, whole: boolean): number | null => {
    const typed = value.replace(/[$,%\s]/g, "");
    if (!typed) return null;
    const n = Number(typed);
    if (Number.isFinite(n) && n >= 0 && (!whole || Number.isInteger(n))) return n;
    bad.push(`${name} must be a ${whole ? "whole " : ""}number.`);
    return null;
  };
  const rate = read(f.rate, "Enquiries That Become Customers", false);
  const inputs: AuditInputs = {
    phone:
      f.from === "none"
        ? null
        : { from: f.from, agreed: f.from === "test" && f.agreed, period: f.period, total: read(f.total, f.from === "test" ? "Tests Made" : "All Calls", true), missed: read(f.missed, "Missed Calls", true), slow: read(f.slow, "Slow Replies", true) },
    quiet: read(f.quiet, "Quotes That Went Quiet", true),
    rate: rate === null ? null : rate / 100,
    sale: read(f.sale, "Average Sale", false),
    contacts: f.contacts,
    serviceId: f.serviceId,
    leakId: f.leakId,
    removed: f.removed,
  };
  const problem = bad[0] ?? auditInputProblem(inputs);
  return problem ? { problem } : { inputs };
}

/** What a stage of the page shows at a glance. A stage nobody could check never reads as fine. */
export function stageNote(findings: Pick<AuditFinding, "leak" | "label">[]): string {
  const leaks = findings.filter((f) => f.leak).length;
  if (leaks) return `${leaks} ${leaks === 1 ? "Leak" : "Leaks"} To Look At`;
  if (findings.some((f) => f.label === "ask")) return "A Question For You";
  return findings.length ? "No Leak Seen" : "Not Checked";
}

const EVERY: Record<AuditPeriod, string> = { week: "a week", "two-weeks": "every two weeks", month: "a month" };

/** When the first fix covers its price: with the calls the slider wins back, or with all of what its leak can cost. Null when there is no amount to work from. */
export function fixCovers({ calls, findings, fix }: Pick<AuditPage, "calls" | "findings" | "fix">, won: number): { lead: string; when: string; weeks: { first: number; last: number | null } | null } | null {
  const leak = fix?.leak && findings.find((f) => f.id === fix.leak!.id);
  if (!fix || !leak) return null;
  const some = leak.id === "missed-calls" && calls ? wonBack(calls, won) : null;
  const cost = some ?? leak.cost;
  if (!cost) return null;
  const at = some ? `At ${won} missed ${won === 1 ? "call" : "calls"} won back ${EVERY[calls!.period]}, that work` : "If all the work at stake here is won back, it";
  if (!fix.price) return { lead: `${at} is worth`, when: `${cost.text} a month`, weeks: null };
  const weeks = weeksToCover(cost, fix);
  if (!weeks) return { lead: `${at} does not cover`, when: "the monthly price", weeks: null };
  const { first, last } = weeks;
  return {
    lead: `${at} ${fix.monthly ? "covers the monthly price and adds up to the one-time price" : "adds up to this price"}`,
    when: first === last ? `in week ${first}` : last ? `between week ${first} and week ${last}` : `in week ${first} at the earliest`,
    weeks,
  };
}

/** How wide each of `n` cards is, in sixths, so every row is full: up to `most` in a row, and never one left alone under a row of three. */
export function evenRows(n: number, most: 2 | 3): number[] {
  if (n === 1) return [6];
  if (most === 2) return Array.from({ length: n }, (_, i) => (n % 2 && i === n - 1 ? 6 : 3));
  // The last two or four cards go two to a row when threes do not come out even.
  const paired = [0, 4, 2][n % 3]!;
  return Array.from({ length: n }, (_, i) => (i < n - paired ? 2 : 3));
}

/** Counts the owner's contact export in the browser: the file is not sent anywhere, and only its counts are kept. */
export async function readContacts(file: File): Promise<{ counts: ContactCounts } | { error: string }> {
  if (/\.(xlsx?|numbers)$/i.test(file.name)) return { error: "Save the list as a CSV file first." };
  return countContacts(Papa.parse<Record<string, string>>(await file.text(), { header: true, skipEmptyLines: "greedy" }).data);
}
