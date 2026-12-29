"use client";

import { PRACTICE_INDUSTRIES, PRACTICE_MANNERS, type PracticeIndustry, type PracticeManner } from "@prepwon/domain";
import { ChevronLeft, ChevronRight, MessageCircle, Phone, Search, Shuffle, ThumbsDown, Timer, type LucideIcon } from "lucide-react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { useAppearance } from "@/components/app/appearance";
import { GuestAvatar } from "@/components/app/guest-avatar";
import { INDUSTRY_ICONS } from "@/components/app/industry-icons";
import { LocalTime } from "@/components/app/local-time";
import { Panel, PanelHead, primaryAction } from "@/components/app/parts";
import { Input } from "@/components/ui/input";
import { pageOf } from "@/lib/paging";
import { practiceNotice } from "@/lib/practice";
import { startOnArrival } from "@/lib/practice-start";
import { cn } from "@/lib/utils";

// Drawn with WebGL, so only in the browser.
const Aura = dynamic(() => import("@/components/agents-ui/agent-audio-visualizer-aura").then((m) => m.AgentAudioVisualizerAura), { ssr: false });

const MOODS: Record<PracticeManner, { icon: LucideIcon; text: string }> = {
  vague: { icon: MessageCircle, text: "Talks freely, but skips exact numbers." },
  busy: { icon: Timer, text: "In a hurry, with short answers." },
  burned: { icon: ThumbsDown, text: "Paid an agency before, and it went badly." },
};

const groupTitle = "m-0 px-4 pb-2 text-xs font-bold text-pw-ink3 sm:px-5";

const tile =
  "relative flex min-w-0 cursor-pointer border border-pw-line text-pw-ink2 transition-colors hover:bg-pw-panel has-checked:border-pw-accent has-checked:bg-pw-hl has-checked:text-pw-ink has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-pw-accent";

/** One height for every prospect, with room for a two-line name. */
const prospectTile = "h-[5.5rem] sm:h-[4.5rem]";

/** A prospect on the calendar whose report is ready. */
export interface PracticeProspect {
  bookingId: string;
  business: string;
  person: string;
  startsAt: string;
}

/** A prospect, any of the industries, or one picked for the rep. */
type Pick = PracticeIndustry | "surprise" | { bookingId: string };

/** Prospects shown at a time: even rows of two or three. */
const PROSPECTS_A_PAGE = 6;

const arrow =
  "inline-flex size-10 cursor-pointer items-center justify-center rounded-pw-6 border border-pw-line bg-transparent text-pw-ink transition-colors hover:bg-pw-hl disabled:cursor-default disabled:opacity-40 disabled:hover:bg-transparent";

const INDUSTRY_TILES = [...PRACTICE_INDUSTRIES, { id: "surprise", name: "Surprise Me" } as const];

/** Who to call: the prospects coming up and every industry on one side, and the owner about to pick up on the other. On a phone the owner stays at the bottom of the screen, so the start is never scrolled away. */
export function PracticePicker({
  audio,
  prospects,
  industry,
  mood: lastMood,
  best,
}: {
  /** The server keeps a call's sound too. */
  audio: boolean;
  /** Soonest first. The next one is picked to start with. */
  prospects: PracticeProspect[];
  industry: PracticeIndustry;
  mood: PracticeManner;
  /** The most numbers this rep has found on one call, by industry name. */
  best: Record<string, number>;
}) {
  const router = useRouter();
  const { appearance } = useAppearance();
  const [pick, setPick] = useState<Pick>(prospects[0] ? { bookingId: prospects[0].bookingId } : industry);
  const [mood, setMood] = useState<PracticeManner>(lastMood);
  const [asked, showPage] = useState(1);
  const [text, setText] = useState("");
  const [going, go] = useTransition();
  // A start that never reached its call must not start a later one.
  useEffect(() => startOnArrival(null), []);

  const words = text.toLowerCase().split(/\s+/).filter(Boolean);
  const matches = (...of: string[]) => words.every((w) => of.join(" ").toLowerCase().includes(w));
  const found = prospects.filter((p) => matches(p.business, p.person));
  const shown = pageOf(found, String(asked), PROSPECTS_A_PAGE);
  const industries = INDUSTRY_TILES.filter((i) => matches(i.name));
  const prospect = typeof pick === "object" ? prospects.find((p) => p.bookingId === pick.bookingId) : undefined;
  const picked = PRACTICE_INDUSTRIES.find((i) => i.id === pick);
  const Icon = picked ? INDUSTRY_ICONS[picked.id] : Shuffle;
  const call = () => {
    const id = (picked ?? PRACTICE_INDUSTRIES[Math.floor(Math.random() * PRACTICE_INDUSTRIES.length)]!).id;
    const address = prospect ? `/app/practice/${prospect.bookingId}` : `/app/practice/industry?industry=${id}&mood=${mood}`;
    startOnArrival(address);
    go(() => router.push(address));
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1.7fr)_minmax(19rem,1fr)]">
      <Panel>
        <PanelHead id="industry-title" title="Who Do You Want To Call?" />
        <label className="relative mx-4 mb-2 block sm:mx-5">
          <span className="sr-only">Search Prospects And Industries</span>
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-pw-ink3" aria-hidden="true" />
          <Input
            type="search"
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              showPage(1);
            }}
            placeholder={prospects.length > 0 ? "Search prospects and industries" : "Search industries"}
            className="h-10 rounded-full border-pw-line bg-pw-surface pl-9 text-sm text-pw-ink"
          />
        </label>
        <div role="radiogroup" aria-labelledby="industry-title">
          {found.length === 0 && industries.length === 0 && (
            <p role="status" className="m-0 px-4 pb-5 text-sm text-pw-ink2 sm:px-5">
              Nothing matches “{text.trim()}”.
            </p>
          )}
          {found.length > 0 && (
            <>
              <div className="flex min-h-10 items-center justify-between gap-3 px-4 pb-2 sm:px-5">
                <h3 id="prospects-title" className="m-0 text-xs font-bold text-pw-ink3">
                  Your Next Calls
                </h3>
                {shown.pages > 1 && (
                  <nav aria-label="Your Next Calls Pages" className="flex items-center gap-2">
                    <span role="status" className="text-xs text-pw-ink2 tabular-nums">
                      {shown.from} to {shown.to} of {shown.total}
                    </span>
                    <button type="button" aria-label="Previous Calls" disabled={shown.page === 1} onClick={() => showPage(shown.page - 1)} className={arrow}>
                      <ChevronLeft className="size-4" aria-hidden="true" />
                    </button>
                    <button type="button" aria-label="Next Calls" disabled={shown.page === shown.pages} onClick={() => showPage(shown.page + 1)} className={arrow}>
                      <ChevronRight className="size-4" aria-hidden="true" />
                    </button>
                  </nav>
                )}
              </div>
              <div role="group" aria-labelledby="prospects-title" className="grid grid-cols-2 gap-2 px-3 pb-4 sm:px-5 xl:grid-cols-3">
                {shown.rows.map((p) => {
                  return (
                    <label key={p.bookingId} className={cn(tile, prospectTile, "items-center gap-2.5 rounded-pw-10 px-2.5 sm:px-3")}>
                      <input type="radio" name="who" value={p.bookingId} checked={p === prospect} onChange={() => setPick({ bookingId: p.bookingId })} className="sr-only" />
                      <GuestAvatar bookingId={p.bookingId} name={p.person} />
                      <span className="flex min-w-0 flex-col">
                        <span className="line-clamp-2 text-sm leading-tight font-bold break-words text-pw-ink">{p.business}</span>
                        <span className="text-xs text-pw-ink3">
                          <LocalTime iso={p.startsAt} />
                        </span>
                      </span>
                    </label>
                  );
                })}
                {/* A short last page keeps its height, so nothing below moves when the page turns. */}
                {shown.pages > 1 && Array.from({ length: PROSPECTS_A_PAGE - shown.rows.length }, (_, i) => <span key={i} className={prospectTile} aria-hidden="true" />)}
              </div>
            </>
          )}
          {prospects.length > 0 && industries.length > 0 && <h3 className={groupTitle}>Any Industry</h3>}
          {industries.length > 0 && (
            <div role="group" aria-label="Any Industry" className="grid grid-cols-3 gap-2 px-3 pb-3 sm:px-5 sm:pb-5 xl:grid-cols-6">
              {industries.map((i) => {
                const TileIcon = i.id === "surprise" ? Shuffle : INDUSTRY_ICONS[i.id];
                const top = best[i.name];
                return (
                  <label key={i.id} className={cn(tile, "min-h-20 flex-col items-center justify-center gap-1.5 xl:min-h-24 rounded-pw-10 px-1 py-2 text-center")}>
                    <input type="radio" name="who" value={i.id} checked={pick === i.id} onChange={() => setPick(i.id)} className="sr-only" />
                    <TileIcon className="size-5 shrink-0" aria-hidden="true" />
                    <span className="flex min-w-0 flex-col">
                      <span className="text-xs leading-tight font-bold text-pw-ink">{i.name}</span>
                      {top !== undefined && <span className="text-xs text-pw-ink3">Best: {top} Of 5</span>}
                    </span>
                  </label>
                );
              })}
            </div>
          )}
        </div>
      </Panel>

      <Panel aria-labelledby="owner-title" className="flex flex-col items-center justify-center gap-4 px-4 py-5 text-center text-pw-ink max-lg:sticky max-lg:bottom-0 max-lg:z-10 max-lg:gap-2 max-lg:py-3 max-lg:shadow-[0_-8px_24px_rgb(0_0_0/0.35)] sm:px-5">
        <div className="relative flex size-40 items-center justify-center max-lg:hidden" aria-hidden="true">
          <Aura
            size="lg"
            // "listening" pulses by setting React state on every frame. On a slow computer that
            // keeps React from ever finishing the move to the next page.
            state="idle"
            themeMode={appearance.mode === "light" ? "light" : "dark"}
            className="absolute inset-0 h-full [mask-image:radial-gradient(closest-side,black_85%,transparent)]"
          />
          {prospect ? <GuestAvatar key={prospect.bookingId} bookingId={prospect.bookingId} name={prospect.person} className="data-[size=lg]:size-16" /> : <Icon className="relative size-9" />}
        </div>
        <div className="flex flex-col gap-1">
          <h2 id="owner-title" className="m-0 font-serif text-xl leading-tight font-medium lg:text-2xl">
            {prospect ? prospect.business : picked ? picked.name : "Any Industry"}
          </h2>
          <p className="m-0 text-sm text-pw-ink2 max-sm:hidden">{prospect ? `Prepwon plays ${prospect.person}, from what the report found.` : MOODS[mood].text}</p>
        </div>
        {!prospect && (
          <div role="radiogroup" aria-label="Owner's Mood" className="grid w-full grid-cols-3 gap-2">
            {PRACTICE_MANNERS.map((m) => {
              const { icon: MoodIcon } = MOODS[m.id];
              return (
                <label key={m.id} className={cn(tile, "min-h-10 items-center justify-center gap-1.5 rounded-pw-8 px-1 py-1 text-sm font-bold lg:min-h-14 lg:flex-col lg:gap-1 lg:py-2")}>
                  <input type="radio" name="mood" value={m.id} checked={mood === m.id} onChange={() => setMood(m.id)} className="sr-only" />
                  <MoodIcon className="size-4" aria-hidden="true" />
                  {m.mood}
                </label>
              );
            })}
          </div>
        )}
        <button type="button" onClick={call} disabled={going} className={cn(primaryAction, "min-h-12 w-full text-base")}>
          <Phone className="size-4" aria-hidden="true" />
          {going ? "Starting…" : "Start The Call"}
        </button>
        <p className="m-0 text-xs text-pw-ink3">{practiceNotice(audio)}</p>
      </Panel>
    </div>
  );
}
