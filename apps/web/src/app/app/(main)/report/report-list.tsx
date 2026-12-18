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

function Rows({ rows }: { rows: ReportRow[] }) {
  return (
    <ItemGroup className="gap-1">
      {rows.map((r) => (
        <Item key={r.bookingId} asChild size="sm" className="rounded-[10px] px-3 hover:bg-pw-panel">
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

/** Every report: search by name or email, filter by status; coming-up calls first. */
export function ReportList({ upcoming, past }: { upcoming: ReportRow[]; past: ReportRow[] }) {
  const [text, setText] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const up = upcoming.filter((r) => matches(r, text, filter));
  const done = past.filter((r) => matches(r, text, filter));
  return (
    <div className="flex flex-col gap-5 px-5 py-6 sm:px-8">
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
        <div role="group" aria-label="Report status" className="flex flex-wrap gap-1 rounded-full bg-pw-panel p-1">
          {FILTERS.map((f) => (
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
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <section aria-labelledby="reports-up" className="flex min-w-0 flex-col gap-2 rounded-[14px] border border-pw-line bg-pw-surface p-3">
          <h2 id="reports-up" className="m-0 px-2 pt-1 text-base font-bold text-pw-ink">
            Coming Up <span className="text-sm font-normal text-pw-ink3">· {up.length}</span>
          </h2>
          {up.length ? <Rows rows={up} /> : <p className="m-0 px-2 pb-2 text-sm text-pw-ink2">No reports here.</p>}
        </section>
        <section aria-labelledby="reports-past" className="flex min-w-0 flex-col gap-2 rounded-[14px] border border-pw-line bg-pw-surface p-3">
          <h2 id="reports-past" className="m-0 px-2 pt-1 text-base font-bold text-pw-ink">
            Past <span className="text-sm font-normal text-pw-ink3">· {done.length}</span>
          </h2>
          {done.length ? <Rows rows={done} /> : <p className="m-0 px-2 pb-2 text-sm text-pw-ink2">No reports here.</p>}
        </section>
      </div>
    </div>
  );
}
