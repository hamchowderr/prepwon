import type { BookedCall } from "./server/calls";
import type { Deal } from "./server/deals";

/** What Home shows: this week's calls, report progress, calls waiting for an outcome, and this month's wins. */
export interface HomeOverview {
  /** Calls starting from now to the end of the next 7 days, not cancelled. */
  week: number;
  /** The next calls, soonest first, at most `limit`. */
  upcoming: BookedCall[];
  /** Of the week's calls: reports ready, and still being written. */
  reports: { ready: number; running: number };
  /** Past calls in the last 30 days, not cancelled, with no outcome saved yet; newest first. */
  toLog: BookedCall[];
  /** Deals won this calendar month (by when they were last saved), and what they are worth. */
  won: { count: number; value: number; monthly: number };
  /** Open deals with a next step. */
  open: number;
}

const DAY = 24 * 60 * 60 * 1000;

export function homeOverview(upcoming: BookedCall[], past: BookedCall[], deals: Deal[], now: Date, limit = 6): HomeOverview {
  const t = now.getTime();
  const live = upcoming.filter((c) => !c.cancelledAt);
  const week = live.filter((c) => c.startsAt && Date.parse(c.startsAt) <= t + 7 * DAY);
  const logged = new Set(deals.map((d) => d.bookingId));
  const toLog = past.filter(
    (c) => !c.cancelledAt && c.startsAt && Date.parse(c.startsAt) >= t - 30 * DAY && Date.parse(c.startsAt) <= t && !logged.has(c.bookingId),
  );
  const month = now.toISOString().slice(0, 7);
  const won = deals.filter((d) => d.stage === "won" && d.updatedAt.slice(0, 7) === month);
  return {
    week: week.length,
    upcoming: live.slice(0, limit),
    reports: {
      ready: week.filter((c) => c.report?.status === "ready").length,
      running: week.filter((c) => !c.report || c.report.status === "researching").length,
    },
    toLog: toLog.slice(0, limit),
    won: { count: won.length, value: won.reduce((n, d) => n + (d.value ?? 0), 0), monthly: won.reduce((n, d) => n + (d.monthly ?? 0), 0) },
    open: deals.filter((d) => d.stage === "open").length,
  };
}

/** The name to show for a call: the researched company, else the guest's name. */
export function callName(call: BookedCall): string {
  return call.report?.content?.company.name || call.prospect.name;
}
