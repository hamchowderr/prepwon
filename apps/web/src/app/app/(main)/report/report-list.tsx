"use client";

import { Search } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { LocalTime } from "@/components/app/local-time";
import { Chip, PageTitle } from "@/components/app/parts";
import { Input } from "@/components/ui/input";
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemTitle } from "@/components/ui/item";
import { cn } from "@/lib/utils";

export type ReportRowStatus = "ready" | "researching" | "incomplete" | "none" | "cancelled";
export interface ReportRow {
  bookingId: string;
  name: string;
  email: string;
  startsAt: string | null;
  status: ReportRowStatus;
  problems: number;
}

const FILTERS = [
  { id: "all", label: "All" },
  { id: "ready", label: "Ready" },
  { id: "researching", label: "Being Written" },
  { id: "incomplete", label: "Incomplete" },
] as const;
type Filter = (typeof FILTERS)[number]["id"];

const CHIP: Record<ReportRowStatus, React.ReactNode> = {
  ready: <Chip tone="good">Report Ready</Chip>,
  researching: <Chip tone="accent">Being Written</Chip>,
  incomplete: <Chip tone="warn">Report Incomplete</Chip>,
  none: <Chip>No Report Yet</Chip>,
  cancelled: <Chip>Meeting Cancelled</Chip>,
};

/** Whether a row passes the search text and the status filter. */
export function matches(row: ReportRow, text: string, filter: Filter): boolean {
  const q = text.trim().toLowerCase();
  if (q && !`${row.name} ${row.email}`.toLowerCase().includes(q)) return false;
  return filter === "all" || row.status === filter;
}

/** The filters worth showing: All and each status some report has, or none when every report has the same one. */
export function filtersFor(rows: ReportRow[]): (typeof FILTERS)[number][] {
  if (new Set(rows.map((r) => r.status)).size < 2) return [];
  return FILTERS.filter((f) => f.id === "all" || rows.some((r) => r.status === f.id));
}

function Rows({ rows }: { rows: ReportRow[] }) {
  return (
    <ItemGroup className="gap-1">
      {rows.map((r) => (
        <Item key={r.bookingId} asChild size="sm" className="rounded-pw-10 px-3 hover:bg-pw-panel">
          <Link href={`/app/report/${r.bookingId}`}>
            <ItemContent className="min-w-0">
              <ItemTitle className="truncate text-sm font-bold text-pw-ink">{r.name}</ItemTitle>
              <ItemDescription className="truncate text-xs text-pw-ink3">
                {r.startsAt ? <LocalTime iso={r.startsAt} /> : "No time set"}
                {r.email && ` · ${r.email}`}
                {r.status === "ready" && ` · ${r.problems} ${r.problems === 1 ? "problem" : "problems"} to confirm`}
              </ItemDescription>
            </ItemContent>
            <ItemActions>{CHIP[r.status]}</ItemActions>
          </Link>
        </Item>
      ))}
    </ItemGroup>
  );
}

function Section({ id, title, rows }: { id: string; title: string; rows: ReportRow[] }) {
  return (
    <section aria-labelledby={id} className="flex min-w-0 flex-col gap-1 rounded-pw-14 border border-pw-line bg-pw-surface p-3">
      <h2 id={id} className="m-0 px-2 pt-1 text-base font-bold text-pw-ink">
        {title} <span className="text-sm font-normal text-pw-ink3">· {rows.length}</span>
      </h2>
      <Rows rows={rows} />
    </section>
  );
}

/** Every report, coming-up calls first. Search by name or email; the status filter shows only when statuses differ. */
export function ReportList({ upcoming, past }: { upcoming: ReportRow[]; past: ReportRow[] }) {
  const [text, setText] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const filters = filtersFor([...upcoming, ...past]);
  const up = upcoming.filter((r) => matches(r, text, filter));
  const done = past.filter((r) => matches(r, text, filter));
  return (
    <div className="flex flex-col gap-4 px-5 py-5 sm:px-6">
      <PageTitle title="Reports" lede="One report for each booked sales call, written before the call." />
      <div className="flex flex-wrap items-center gap-3">
        <label className="relative min-w-0 flex-1 basis-60">
          <span className="sr-only">Search Reports</span>
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-pw-ink3" aria-hidden="true" />
          <Input
            type="search"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Search by company or email"
            className="h-10 rounded-full border-pw-line bg-pw-surface pl-9 text-sm text-pw-ink"
          />
        </label>
        {filters.length > 0 && (
          <div role="group" aria-label="Report status" className="flex flex-wrap gap-1 rounded-full bg-pw-panel p-1">
            {filters.map((f) => (
              <button
                key={f.id}
                type="button"
                aria-pressed={filter === f.id}
                onClick={() => setFilter(f.id)}
                className={cn(
                  "rounded-full px-3 py-1 text-sm font-semibold whitespace-nowrap text-pw-ink2",
                  filter === f.id && "bg-pw-hl text-pw-ink",
                )}
              >
                {f.label}
              </button>
            ))}
          </div>
        )}
      </div>
      {up.length + done.length === 0 && <p className="m-0 text-sm text-pw-ink2">No reports match.</p>}
      <div className={cn("grid items-start gap-4", up.length > 0 && done.length > 0 && "lg:grid-cols-2")}>
        {up.length > 0 && <Section id="reports-up" title="Coming Up" rows={up} />}
        {done.length > 0 && <Section id="reports-past" title="Past" rows={done} />}
      </div>
    </div>
  );
}
