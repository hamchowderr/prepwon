"use client";

import { Search } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { LocalTime } from "@/components/app/local-time";
import { PageTitle, Panel } from "@/components/app/parts";
import { Input } from "@/components/ui/input";
import { type CallGroup, type CallRowData, type CallScope, callMatches } from "@/lib/call-name";
import { cn } from "@/lib/utils";

/** A row's data plus its bot and report chips, drawn on the server. */
export type CallRow = CallRowData & { chips: React.ReactNode };

const GROUPS: { id: CallGroup; label: string; empty: string }[] = [
  { id: "upcoming", label: "Upcoming", empty: "No calls coming up." },
  { id: "past", label: "Past", empty: "No past calls." },
  { id: "cancelled", label: "Cancelled", empty: "No cancelled calls." },
];
const SCOPES: { id: CallScope; label: string }[] = [
  { id: "team", label: "Team" },
  { id: "mine", label: "Mine" },
];

function Segments<T extends string>({ label, items, value, onChange }: { label: string; items: { id: T; label: string; count?: number }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div role="group" aria-label={label} className="flex gap-1 rounded-full bg-pw-panel p-1">
      {items.map((i) => (
        <button
          key={i.id}
          type="button"
          aria-pressed={value === i.id}
          onClick={() => onChange(i.id)}
          className={cn("cursor-pointer rounded-full border-0 bg-transparent px-3 py-1 text-sm font-semibold whitespace-nowrap text-pw-ink2", value === i.id && "bg-pw-hl text-pw-ink")}
        >
          {i.label}
          {i.count !== undefined && <span className="ml-1 font-normal text-pw-ink3">{i.count}</span>}
        </button>
      ))}
    </div>
  );
}

/** Every booked call: upcoming, past or cancelled, the team's or the rep's own, with search. */
export function CallList({ rows }: { rows: CallRow[] }) {
  const [group, setGroup] = useState<CallGroup>("upcoming");
  const [scope, setScope] = useState<CallScope>("team");
  const [text, setText] = useState("");
  const shown = rows.filter((r) => callMatches(r, group, scope, text));
  const count = (g: CallGroup) => rows.filter((r) => callMatches(r, g, scope, text)).length;
  return (
    <div className="flex flex-col gap-5 px-5 py-6 sm:px-8">
      <PageTitle title="Calls" lede="Every booked call, with its report and its meeting bot." />
      <div className="flex flex-wrap items-center gap-3">
        <label className="relative min-w-0 flex-1 basis-60">
          <span className="sr-only">Search Calls</span>
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-pw-ink3" aria-hidden="true" />
          <Input
            type="search"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Search by name or email"
            className="h-10 rounded-full border-pw-line bg-pw-surface pl-9 text-sm text-pw-ink"
          />
        </label>
        <Segments label="Which Calls" items={GROUPS.map((g) => ({ ...g, count: count(g.id) }))} value={group} onChange={setGroup} />
        <Segments label="Whose Calls" items={SCOPES} value={scope} onChange={setScope} />
      </div>
      <Panel>
        {shown.length === 0 ? (
          <p className="m-0 p-5 text-sm text-pw-ink2">{text ? "No call matches. Try another word." : GROUPS.find((g) => g.id === group)!.empty}</p>
        ) : (
          <ul className="m-0 list-none px-5 py-1" aria-label={`${GROUPS.find((g) => g.id === group)!.label} calls`}>
            {shown.map((c) => (
              <li key={c.bookingId} className="border-t border-pw-line first:border-t-0">
                <Link href={`/app/report/${c.bookingId}`} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 py-3 no-underline">
                  <span className="min-w-0 flex-1 basis-56 leading-tight">
                    <span className="block truncate text-[0.9375rem] font-semibold text-pw-ink">{c.name}</span>
                    <span className="block truncate text-xs text-pw-ink3">
                      {c.startsAt ? <LocalTime iso={c.startsAt} /> : "No time set"}
                      {c.platform && <> · {c.platform}</>}
                      {c.email && c.email !== c.name && <> · {c.email}</>}
                    </span>
                  </span>
                  <span className="flex flex-wrap gap-2">{c.chips}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
