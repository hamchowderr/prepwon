"use client";

import { Search } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { LocalTime } from "@/components/app/local-time";
import { initials } from "@/components/app/nav";
import { Pager } from "@/components/app/pager";
import { PageTitle, Panel, pageFrame } from "@/components/app/parts";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Input } from "@/components/ui/input";
import { type CallGroup, type CallOwner, type CallRowData, callMatches, type RowBot } from "@/lib/call-name";
import { pageOf } from "@/lib/paging";
import { cn } from "@/lib/utils";
import { BotButton } from "./bot-button";

/** A row's data, its bot (null for a cancelled call), and its report chip drawn on the server. */
export type CallRow = CallRowData & { bot: RowBot | null; chips: React.ReactNode };

const GROUPS: { id: CallGroup; label: string; empty: string }[] = [
  { id: "upcoming", label: "Upcoming", empty: "No calls coming up." },
  { id: "past", label: "Past", empty: "No past calls." },
  { id: "cancelled", label: "Cancelled", empty: "No cancelled calls." },
];

/** Whose call it is, as a small circle with their initials; your own are in the accent colour. */
function OwnerIcon({ owner }: { owner: CallOwner }) {
  const label = owner.you ? "Your Call" : `${owner.name}'s Call`;
  return (
    <Avatar size="sm" role="img" aria-label={label} title={label}>
      <AvatarFallback className={cn("text-[0.625rem] font-bold", owner.you ? "bg-pw-accent text-pw-on-accent" : "bg-pw-hl text-pw-ink")}>{initials(owner.name)}</AvatarFallback>
    </Avatar>
  );
}

/** Divides by 2, 3, 4 and 6, the columns the cards sit in, so every full page ends on a full row. */
const CARDS_PER_PAGE = 12;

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

/** Every booked call of the whole team: upcoming, past or cancelled, with search. */
export function CallList({ rows }: { rows: CallRow[] }) {
  const [group, setGroup] = useState<CallGroup>("upcoming");
  const [text, setText] = useState("");
  const query = Object.fromEntries(useSearchParams());
  const { rows: shown, ...page } = pageOf(rows.filter((r) => callMatches(r, group, text)), query.page, CARDS_PER_PAGE);
  // A new filter or search starts from its first page. The rows are here already, so the server isn't asked.
  const firstPage = () => query.page && window.history.replaceState(null, "", window.location.pathname);
  const count = (g: CallGroup) => rows.filter((r) => callMatches(r, g, text)).length;
  return (
    <div className={pageFrame}>
      <PageTitle title="Calls" lede="Every booked call, with its report and its meeting bot." />
      <div className="flex flex-wrap items-center gap-3">
        <label className="relative min-w-0 flex-1 basis-60">
          <span className="sr-only">Search Calls</span>
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-pw-ink3" aria-hidden="true" />
          <Input
            type="search"
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              firstPage();
            }}
            placeholder="Search by name or email"
            className="h-10 rounded-full border-pw-line bg-pw-surface pl-9 text-sm text-pw-ink"
          />
        </label>
        <Segments label="Which Calls" items={GROUPS.map((g) => ({ ...g, count: count(g.id) }))} value={group}
          onChange={(g) => {
            setGroup(g);
            firstPage();
          }}
        />
      </div>
      {shown.length === 0 ? (
        <Panel>
          <p className="m-0 p-5 text-sm text-pw-ink2">{text ? "No call matches. Try another word." : GROUPS.find((g) => g.id === group)!.empty}</p>
        </Panel>
      ) : (
        <ul className="m-0 grid list-none grid-cols-2 gap-3 p-0 md:grid-cols-3 lg:grid-cols-4 min-[87.5rem]:grid-cols-6" aria-label={`${GROUPS.find((g) => g.id === group)!.label} calls`}>
          {shown.map((c) => (
            <li key={c.bookingId} className="flex aspect-square min-w-0 flex-col gap-3 rounded-pw-14 border border-pw-line bg-pw-surface p-3 hover:border-pw-ink3 sm:p-4">
              <Link href={`/app/report/${c.bookingId}`} className="flex min-h-0 flex-1 flex-col gap-1 no-underline">
                <span className="flex items-start justify-between gap-2">
                  <span className="line-clamp-2 min-w-0 text-[0.9375rem] leading-tight font-semibold break-words text-pw-ink">{c.name}</span>
                  {c.owners.length > 0 && (
                    <span className="flex shrink-0 -space-x-1.5">
                      {c.owners.map((o) => (
                        <OwnerIcon key={o.name} owner={o} />
                      ))}
                    </span>
                  )}
                </span>
                <span className="text-xs text-pw-ink2">{c.startsAt ? <LocalTime iso={c.startsAt} /> : "No time set"}</span>
                {c.platform && <span className="truncate text-xs text-pw-ink3">{c.platform}</span>}
                {c.email && c.email !== c.name && <span className="hidden truncate text-xs text-pw-ink3 sm:block">{c.email}</span>}
                <span className="mt-auto flex flex-wrap gap-2">{c.chips}</span>
              </Link>
              {c.bot && <BotButton bookingId={c.bookingId} name={c.name} bot={c.bot} open={c.group === "upcoming"} />}
            </li>
          ))}
        </ul>
      )}
      <Pager of={page} param="page" query={query} label="Calls" />
    </div>
  );
}
