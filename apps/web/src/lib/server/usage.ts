import { apiBase, forward } from "./api";

type Env = Record<string, string | undefined>;

export type UsageKind = "bot_minutes" | "research_runs" | "model_tokens" | "practice_minutes";
export type UsageItem = { kind: UsageKind; used: number; limit: number | null };
/** This month's use of the platform's keys against the company's caps. `resetsOn` is the server's display text, e.g. "January 1". */
export type UsageView = { month: string; resetsOn: string; items: UsageItem[] };

/** Null when this web app has no API server, or the server counts no usage. */
export async function loadUsage(
  orgId: string,
  cookie: string | null,
  env: Env = process.env,
  fetcher: typeof fetch = fetch,
): Promise<UsageView | null> {
  if (!apiBase(env)) return null;
  const res = await forward(`/orgs/${orgId}/usage`, { cookie }, env, fetcher);
  if (!res.ok) return null;
  return (await res.json()) as UsageView;
}

export const USAGE_LABELS: Record<UsageKind, string> = {
  bot_minutes: "Notetaker Minutes",
  research_runs: "Reports",
  model_tokens: "AI Allowance",
  practice_minutes: "Practice Minutes",
};

const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });
const whole = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });

/** "120 of 600", "1.2M of 5M", or "120 · No Cap"; and how full, 0 to 1 (null without a cap). */
export function usageLine(item: UsageItem): { text: string; share: number | null; full: boolean } {
  const n = item.kind === "model_tokens" ? compact : whole;
  if (item.limit === null) return { text: `${n.format(item.used)} · No Cap`, share: null, full: false };
  const share = item.limit === 0 ? 1 : Math.min(1, item.used / item.limit);
  return { text: `${n.format(item.used)} of ${n.format(item.limit)}`, share, full: item.used >= item.limit };
}
