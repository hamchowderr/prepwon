"use client";

import type { DealStage, Lever } from "@prepwon/domain";
import { chargeText, STAGE_NAMES } from "@prepwon/domain";
import { Search } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { GuestAvatar } from "@/components/app/guest-avatar";
import { LocalTime } from "@/components/app/local-time";
import { Pager } from "@/components/app/pager";
import { PageTitle, Panel, pageFrame } from "@/components/app/parts";
import { Input } from "@/components/ui/input";
import { CATEGORY_COLORS, CATEGORY_NAMES } from "@/lib/levers";
import { pageOf } from "@/lib/paging";
import { cn } from "@/lib/utils";

export type ReportRowStatus = "ready" | "researching" | "incomplete" | "none" | "cancelled";
export interface ReportRow {
  bookingId: string;
  name: string;
  email: string;
  industry: string | null;
  startsAt: string | null;
  status: ReportRowStatus;
  /** The part of the business the report says to start with. */
  start: Lever | null;
  /** The org's services that work on it. */
  services: string[];
  /** The first question to ask. */
  ask: string | null;
  /** How the call went, once the rep has said. */
  outcome: { stage: DealStage; reason: string | null; nextStep: string | null; value: number | null; monthly: number | null } | null;
}

type Group = "upcoming" | "past";
const GROUPS: { id: Group; label: string; empty: string }[] = [
  { id: "upcoming", label: "Coming Up", empty: "No calls coming up." },
  { id: "past", label: "Past", empty: "No past calls." },
];

/** Two rows of three on a desktop, so a page of reports fits the screen; also full rows at two across. */
const REPORTS_PER_PAGE = 6;

const PLAIN = "bg-pw-panel text-pw-ink";

/** Said in the coloured part of a card whose report cannot say where to start. */
const NOT_READY: Record<ReportRowStatus, { title: string; text: string }> = {
  ready: { title: "Report Ready", text: "Open it for the questions to ask." },
  researching: { title: "Being Written", text: "The research is running. The report shows here when it is done." },
  incomplete: { title: "Report Incomplete", text: "Open it to see what is missing." },
  none: { title: "No Report Yet", text: "Open it to have one written." },
  cancelled: { title: "Meeting Cancelled", text: "This meeting was called off." },
};

const STAGES: Record<DealStage, { title: string; tone: string }> = {
  won: { title: "Won", tone: "bg-pw-good-bg text-pw-good" },
  lost: { title: "Lost", tone: "bg-pw-warn-bg text-pw-warn" },
  open: { title: "Still Open", tone: "bg-pw-hl text-pw-ink" },
  no_show: { title: STAGE_NAMES.no_show, tone: PLAIN },
  not_fit: { title: STAGE_NAMES.not_fit, tone: PLAIN },
};

/** What a card says under the name: a coloured line, what stands beside or under it, and the words below. */
function cardWords(r: ReportRow, past: boolean): { label: string; title: string; tone: string; aside?: string; text: string | null; quote?: boolean } {
  if (r.status === "cancelled") return { label: "The Call", ...NOT_READY.cancelled, tone: PLAIN };
  if (past) {
    if (!r.outcome) return { label: "How It Went", title: "No Outcome Yet", tone: PLAIN, text: "Open it to say how the call went." };
    const { stage, reason, nextStep, value, monthly } = r.outcome;
    const aside = value || monthly ? chargeText({ once: value ?? 0, monthly: monthly ?? 0 }) : undefined;
    return { label: "How It Went", ...STAGES[stage], aside, text: nextStep ? `Next: ${nextStep}` : reason };
  }
  if (!r.start && !r.ask) return { label: "Report", ...NOT_READY[r.status], tone: PLAIN };
  return {
    label: "Start With",
    title: r.start ? CATEGORY_NAMES[r.start] : "The Questions",
    tone: r.start ? CATEGORY_COLORS[r.start].tag : PLAIN,
    aside: r.services.join(", ") || undefined,
    text: r.ask && `“${r.ask}”`,
    quote: true,
  };
}

/** Whether a report passes the search text. */
export function matches(row: Pick<ReportRow, "name" | "email" | "industry">, text: string): boolean {
  const q = text.trim().toLowerCase();
  return !q || `${row.name} ${row.email} ${row.industry ?? ""}`.toLowerCase().includes(q);
}

/** One report: whose it is, where to start and the first thing to ask; after the call, how it went. */
function ReportCard({ report: r, past }: { report: ReportRow; past: boolean }) {
  const w = cardWords(r, past);
  return (
    <li className="relative flex min-w-0 flex-col gap-3 rounded-pw-14 border border-pw-line bg-pw-surface p-4 transition-colors hover:border-pw-ink3">
      <span className="flex items-center gap-3">
        <GuestAvatar bookingId={r.bookingId} name={r.name} />
        <span className="flex min-w-0 flex-1 flex-col">
          <Link href={`/app/report/${r.bookingId}`} className="truncate text-base font-bold text-pw-ink no-underline after:absolute after:inset-0 after:rounded-pw-14">
            {r.name}
          </Link>
          <span className="truncate text-sm text-pw-ink2">
            {r.startsAt ? <LocalTime iso={r.startsAt} /> : "No Time Set"}
            {r.industry && ` · ${r.industry}`}
          </span>
        </span>
      </span>
      <span className={cn("flex min-h-[5.25rem] flex-col justify-center rounded-pw-10 px-3.5 py-2.5", w.tone)}>
        <span className="text-xs font-semibold opacity-80">{w.label}</span>
        <span className="text-lg leading-tight font-bold">{w.title}</span>
        {w.aside && <span className="truncate text-sm">{w.aside}</span>}
      </span>
      <p className={cn("m-0 line-clamp-3", w.quote ? "font-serif text-lg leading-snug text-pw-ink" : "text-[0.9375rem] text-pw-ink2")}>{w.text}</p>
    </li>
  );
}

/** Every report as a card: coming-up calls, or past ones. Opens on coming up when there is any. */
export function ReportList({ upcoming, past }: { upcoming: ReportRow[]; past: ReportRow[] }) {
  const [group, setGroup] = useState<Group>(upcoming.length > 0 ? "upcoming" : "past");
  const [text, setText] = useState("");
  const query = Object.fromEntries(useSearchParams());
  const found = { upcoming: upcoming.filter((r) => matches(r, text)), past: past.filter((r) => matches(r, text)) };
  const { rows, ...page } = pageOf(found[group], query.page, REPORTS_PER_PAGE);
  // A new group or search starts from its first page. The reports are here already, so the server isn't asked.
  const firstPage = () => query.page && window.history.replaceState(null, "", window.location.pathname);
  return (
    <div className={pageFrame}>
      <PageTitle title="Reports" lede="What to know and ask before each booked sales call." />
      <div className="flex flex-wrap items-center gap-3">
        <div role="group" aria-label="Which Reports" className="flex gap-1 rounded-full bg-pw-panel p-1">
          {GROUPS.map((g) => (
            <button
              key={g.id}
              type="button"
              aria-pressed={group === g.id}
              onClick={() => {
                setGroup(g.id);
                firstPage();
              }}
              className={cn("cursor-pointer rounded-full border-0 bg-transparent px-3 py-1 text-sm font-semibold whitespace-nowrap text-pw-ink2", group === g.id && "bg-pw-hl text-pw-ink")}
            >
              {g.label}
              <span className="ml-1 font-normal text-pw-ink3">{found[g.id].length}</span>
            </button>
          ))}
        </div>
        <label className="relative w-full sm:w-72">
          <span className="sr-only">Search Reports</span>
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-pw-ink3" aria-hidden="true" />
          <Input
            type="search"
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              firstPage();
            }}
            placeholder="Search by company or industry"
            className="h-10 rounded-full border-pw-line bg-pw-surface pl-9 text-sm text-pw-ink"
          />
        </label>
      </div>
      {rows.length === 0 ? (
        <Panel className="w-fit">
          <p className="m-0 px-4 py-3 text-sm text-pw-ink2">{text ? "No report matches. Try another word." : GROUPS.find((g) => g.id === group)!.empty}</p>
        </Panel>
      ) : (
        <div className="@container">
          <ul aria-label={`${GROUPS.find((g) => g.id === group)!.label} Reports`} className="m-0 grid list-none auto-rows-fr grid-cols-1 gap-4 p-0 @[41rem]:grid-cols-2 @[62rem]:grid-cols-3">
            {rows.map((r) => (
              <ReportCard key={r.bookingId} report={r} past={group === "past"} />
            ))}
          </ul>
        </div>
      )}
      <Pager of={page} param="page" query={query} label="Reports" />
    </div>
  );
}
