"use client";

import { Bell, Bot, CalendarX, ChartNoAxesColumnIncreasing, ChevronLeft, ChevronRight, CircleAlert, Eye, FileText, Gauge, Handshake, Hourglass, type LucideIcon, Phone, Sprout } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Item, ItemContent, ItemDescription, ItemGroup, ItemMedia, ItemTitle } from "@/components/ui/item";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { newCount, type Notice } from "@/lib/notices";
import { pageOf } from "@/lib/paging";
import { cn } from "@/lib/utils";
import { LocalTime } from "./local-time";

/** How often an open tab looks for new notices. */
const EVERY_MS = 60_000;

const ICONS: Record<string, LucideIcon> = {
  notes_ready: FileText,
  notes_failed: CircleAlert,
  bot_joined: Bot,
  page_opened: Eye,
  page_accepted: Handshake,
  calendar_disconnected: CalendarX,
  usage_cap: Gauge,
  trial_ending: Hourglass,
  deal_quiet: Hourglass,
  next_offer: Sprout,
  results_due: ChartNoAxesColumnIncreasing,
  unpaid: Phone,
};

const step = "inline-flex size-9 cursor-pointer items-center justify-center rounded-pw-6 border border-pw-line bg-transparent text-pw-ink hover:bg-pw-hl disabled:cursor-default disabled:opacity-40";

function Row({ notice, onOpen }: { notice: Notice; onOpen: () => void }) {
  const Icon = ICONS[notice.kind] ?? Bell;
  const inside = (
    <>
      <ItemMedia variant="icon" className="border-pw-line bg-pw-panel text-pw-ink2">
        <Icon aria-hidden="true" />
      </ItemMedia>
      <ItemContent className="min-w-0">
        <ItemTitle className={cn("w-auto text-pw-ink", notice.unread ? "font-bold" : "font-normal")}>{notice.text}</ItemTitle>
        <ItemDescription className="text-xs text-pw-ink3">
          <LocalTime iso={notice.createdAt} />
        </ItemDescription>
      </ItemContent>
      {notice.unread && (
        <span className="mt-1.5 size-2 shrink-0 self-start rounded-full bg-pw-accent">
          <span className="sr-only">New</span>
        </span>
      )}
    </>
  );
  const look = "flex-nowrap gap-3 rounded-pw-10 px-3 py-2";
  return (
    <div role="listitem">
      {notice.link ? (
        <Item asChild size="sm" className={cn(look, "hover:bg-pw-hl")}>
          <Link href={notice.link} onClick={onOpen}>
            {inside}
          </Link>
        </Item>
      ) : (
        <Item size="sm" className={look}>
          {inside}
        </Item>
      )}
    </div>
  );
}

/** The bell in the header: how many notices are new, and a panel to read them in. Opening it marks them read. */
export function NoticesBell({ className }: { className: string }) {
  const path = usePathname();
  const [notices, setNotices] = useState<Notice[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(false);
  const [page, setPage] = useState(1);
  const latest = useRef(0);
  const opened = useRef(false);
  /** The mark-as-read in flight: a look started before it lands would count read notices as new. */
  const marking = useRef<Promise<unknown>>(Promise.resolve());

  const load = useCallback(async (): Promise<Notice[] | null> => {
    const turn = ++latest.current;
    await marking.current;
    try {
      const res = await fetch("/api/notices");
      if (!res.ok) throw new Error(String(res.status));
      const { notices: found } = (await res.json()) as { notices: Notice[] };
      if (turn !== latest.current) return null;
      setNotices(found);
      setFailed(false);
      return found;
    } catch {
      if (turn === latest.current) setFailed(true);
      return null;
    }
  }, []);

  useEffect(() => {
    // An open panel keeps what it shows.
    const look = () => {
      if (!opened.current && document.visibilityState === "visible") void load();
    };
    look();
    const id = setInterval(look, EVERY_MS);
    document.addEventListener("visibilitychange", look);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", look);
    };
  }, [load, path]);

  async function change(next: boolean) {
    opened.current = next;
    setOpen(next);
    if (!next) {
      setNotices((all) => all?.map((x) => ({ ...x, unread: false })) ?? null);
      return;
    }
    setPage(1);
    const newest = (await load())?.[0];
    if (!newest?.unread) return;
    marking.current = fetch("/api/notices", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ newest: newest.id }),
      keepalive: true,
    }).catch(() => undefined);
  }

  const count = open ? null : newCount(notices ?? []);
  const shown = pageOf(notices ?? [], String(page));
  return (
    <Popover open={open} onOpenChange={(next) => void change(next)}>
      <PopoverTrigger className={cn(className, "relative")} aria-label={count ? `Notices, ${count} new` : "Notices"}>
        <Bell className="size-4" aria-hidden="true" />
        {count && (
          <span aria-hidden="true" className="absolute top-0.5 right-0 flex h-4 min-w-4 items-center justify-center rounded-full bg-pw-accent px-1 text-[0.625rem] leading-none font-bold text-pw-on-accent tabular-nums">
            {count}
          </span>
        )}
      </PopoverTrigger>
      <PopoverContent aria-labelledby="notices-title" align="end" collisionPadding={12} className="w-96 max-w-[calc(100vw-1.5rem)] border-pw-line p-2">
        <h2 id="notices-title" className="m-0 px-3 pt-2 pb-1 text-base font-bold text-pw-ink">
          Notices
        </h2>
        {shown.total > 0 ? (
          <ItemGroup>
            {shown.rows.map((x) => (
              <Row key={x.id} notice={x} onOpen={() => void change(false)} />
            ))}
          </ItemGroup>
        ) : (
          <p className="m-0 px-3 pt-1 pb-3 text-sm text-pw-ink2">
            {failed ? "Your notices could not be loaded. Close this and open it again." : notices ? "Nothing yet. You are told here when call notes are ready or a prospect opens their page." : "Loading…"}
          </p>
        )}
        {shown.pages > 1 && (
          <nav aria-label="Notices Pages" className="mt-1 flex items-center justify-between gap-3 px-3 py-2">
            <span className="text-sm text-pw-ink2 tabular-nums">
              {shown.from} to {shown.to} of {shown.total}
            </span>
            <span className="flex gap-2">
              <button type="button" className={step} aria-label="Previous Page" disabled={shown.page === 1} onClick={() => setPage(shown.page - 1)}>
                <ChevronLeft className="size-4" aria-hidden="true" />
              </button>
              <button type="button" className={step} aria-label="Next Page" disabled={shown.page === shown.pages} onClick={() => setPage(shown.page + 1)}>
                <ChevronRight className="size-4" aria-hidden="true" />
              </button>
            </span>
          </nav>
        )}
      </PopoverContent>
    </Popover>
  );
}
