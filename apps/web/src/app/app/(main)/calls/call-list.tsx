"use client";

import { Search, X } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { Pager } from "@/components/app/pager";
import { PageTitle, Panel, pageFrame, secondaryAction } from "@/components/app/parts";
import { Input } from "@/components/ui/input";
import { useCardRoom } from "@/hooks/use-card-room";
import { fitCards } from "@/lib/call-fit";
import { type CallGroup, callMatches, type RecordBy } from "@/lib/call-name";
import { pageOf } from "@/lib/paging";
import { cn } from "@/lib/utils";
import { chooseRecordBy, removeCallCards } from "./actions";
import { CallCard, type CallRow, shapeOf } from "./call-card";

const GROUPS: { id: CallGroup; label: string; empty: string }[] = [
  { id: "upcoming", label: "Upcoming", empty: "No calls coming up." },
  { id: "past", label: "Past", empty: "No past calls." },
  { id: "cancelled", label: "Cancelled", empty: "No cancelled calls." },
];

/** Cards to a page on a phone, where they sit in one column and the page scrolls. */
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

/** What was last taken off the lists, with its undo, or why a change could not be made. */
type Removal = { text: string; ids: string[] } | { error: string };

/**
 * Every booked call of the whole team: upcoming, past or cancelled, with search.
 * On a computer a page holds only the cards that fit the window, so it never scrolls.
 */
export function CallList({ rows, desktop }: { rows: CallRow[]; desktop: boolean }) {
  const [group, setGroup] = useState<CallGroup>("upcoming");
  const [text, setText] = useState("");
  const query = Object.fromEntries(useSearchParams());
  const [removal, setRemoval] = useState<Removal | null>(null);
  const [busy, setBusy] = useState<string[]>([]);
  const [working, startWork] = useTransition();
  const matching = rows.filter((r) => callMatches(r, group, text));
  const frame = useRef<HTMLDivElement>(null);
  const grid = useRef<HTMLUListElement>(null);
  const room = useCardRoom(frame, grid);
  const shapes = (dense: boolean) => matching.map((r) => shapeOf(r, dense));
  const fit = room ? fitCards(shapes(false), shapes(true), room) : { size: CARDS_PER_PAGE, dense: false };
  const { rows: shown, ...page } = pageOf(matching, query.page, fit.size);
  const remove = (ids: string[], done: string, notSales = false) => {
    setBusy(ids);
    startWork(async () => {
      const r = await removeCallCards(ids, { notSales });
      setRemoval("error" in r ? r : { text: done, ids });
      setBusy([]);
    });
  };
  const undo = (ids: string[]) =>
    startWork(async () => {
      const r = await removeCallCards(ids, { undo: true });
      setRemoval("error" in r ? r : null);
    });
  const recordBy = (id: string, by: RecordBy) => {
    setBusy([id]);
    startWork(async () => {
      const r = await chooseRecordBy(id, by);
      setRemoval("error" in r ? r : null);
      setBusy([]);
    });
  };
  // A new filter or search starts from its first page. The rows are here already, so the server isn't asked.
  const firstPage = () => query.page && window.history.replaceState(null, "", window.location.pathname);
  const count = (g: CallGroup) => rows.filter((r) => callMatches(r, g, text)).length;
  return (
    <div ref={frame} className={pageFrame}>
      <PageTitle
        title="Calls"
        lede="Every booked call, with its report and its meeting bot."
        aside={
          <div className="flex flex-wrap items-center gap-3 max-sm:w-full">
            {group === "cancelled" && matching.length > 1 && (
              <button
                type="button"
                disabled={working}
                onClick={() => remove(matching.map((r) => r.bookingId), `Removed ${matching.length} cancelled calls.`)}
                className={cn(secondaryAction, "min-h-10 rounded-full")}
              >
                Remove All {matching.length}
              </button>
            )}
            <label className="relative w-56 max-sm:w-full">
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
                setRemoval(null);
                firstPage();
              }}
            />
            {room && <Pager of={page} param="page" query={query} label="Calls" className="border-0 p-0 sm:px-0" />}
          </div>
        }
      />
      {removal && (
        // Over the page, so it doesn't push the cards past the window.
        <p role="status" className="fixed bottom-5 left-1/2 z-50 m-0 flex w-max max-w-[min(36rem,calc(100vw-2rem))] -translate-x-1/2 items-center gap-3 rounded-pw-10 border border-pw-line bg-pw-panel px-3 py-2 text-sm text-pw-ink shadow-lg">
          {"error" in removal ? <span className="text-pw-warn">{removal.error}</span> : <span className="min-w-0">{removal.text}</span>}
          {"ids" in removal && (
            <button type="button" disabled={working} onClick={() => undo(removal.ids)} className="cursor-pointer border-0 bg-transparent p-0 font-bold text-pw-ink underline">
              Undo
            </button>
          )}
          <button type="button" aria-label="Close" onClick={() => setRemoval(null)} className="inline-flex cursor-pointer border-0 bg-transparent p-1 text-pw-ink2 hover:text-pw-ink">
            <X className="size-4" aria-hidden="true" />
          </button>
        </p>
      )}
      {shown.length === 0 ? (
        <Panel className="w-fit">
          <p className="m-0 px-4 py-3 text-sm text-pw-ink2">{text ? "No call matches. Try another word." : GROUPS.find((g) => g.id === group)!.empty}</p>
        </Panel>
      ) : (
        // Until the window is measured, cards past its foot are cut off instead of making the page scroll.
        <div className={cn("@container", room === undefined && "md:max-h-[calc(100svh-10.5rem)] md:overflow-hidden")}>
          <ul ref={grid} className="m-0 grid list-none grid-cols-1 gap-3 p-0 @[41rem]:grid-cols-2 @[62rem]:grid-cols-3 @[82rem]:grid-cols-4" aria-label={`${GROUPS.find((g) => g.id === group)!.label} calls`}>
            {shown.map((c) => (
              <CallCard
                key={c.bookingId}
                call={c}
                dense={fit.dense}
                desktop={desktop}
                onRecordBy={(by) => recordBy(c.bookingId, by)}
                removing={busy.includes(c.bookingId)}
                onRemove={(notSales) =>
                  remove([c.bookingId], notSales ? `${c.name} is no longer a sales call. Later meetings with only the same guests are left out too.` : `Removed ${c.name}.`, notSales)
                }
              />
            ))}
          </ul>
        </div>
      )}
      {room === null && <Pager of={page} param="page" query={query} label="Calls" />}
    </div>
  );
}
