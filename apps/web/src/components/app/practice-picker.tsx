"use client";

import { PRACTICE_INDUSTRIES, PRACTICE_MANNERS, type PracticeIndustry, type PracticeManner } from "@prepwon/domain";
import { Building2, MessageCircle, Phone, Shuffle, ThumbsDown, Timer, type LucideIcon } from "lucide-react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { useAppearance } from "@/components/app/appearance";
import { INDUSTRY_ICONS } from "@/components/app/industry-icons";
import { LocalTime } from "@/components/app/local-time";
import { Panel, PanelHead, primaryAction } from "@/components/app/parts";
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

const iconOf = (p: PracticeProspect): LucideIcon => (p.industry ? INDUSTRY_ICONS[p.industry] : Building2);

const groupTitle = "m-0 px-4 pb-2 text-xs font-bold text-pw-ink3 sm:px-5";

const tile =
  "relative flex min-w-0 cursor-pointer border border-pw-line text-pw-ink2 transition-colors hover:bg-pw-panel has-checked:border-pw-accent has-checked:bg-pw-hl has-checked:text-pw-ink has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-pw-accent";

/** A prospect on the calendar whose report is ready. */
export interface PracticeProspect {
  bookingId: string;
  business: string;
  person: string;
  startsAt: string;
  industry: PracticeIndustry | null;
}

/** A prospect, any of the industries, or one picked for the rep. */
type Pick = PracticeIndustry | "surprise" | { bookingId: string };

/** Prospects shown before the rest are asked for. */
const FIRST_PROSPECTS = 6;

/** Who to call: the prospects coming up and every industry on one side, and the owner about to pick up on the other. */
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
  const [all, showAll] = useState(false);
  const [going, go] = useTransition();
  // A start that never reached its call must not start a later one.
  useEffect(() => startOnArrival(null), []);

  const prospect = typeof pick === "object" ? prospects.find((p) => p.bookingId === pick.bookingId) : undefined;
  const picked = PRACTICE_INDUSTRIES.find((i) => i.id === pick);
  const Icon = prospect ? iconOf(prospect) : picked ? INDUSTRY_ICONS[picked.id] : Shuffle;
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
        <div role="radiogroup" aria-labelledby="industry-title">
          {prospects.length > 0 && (
            <>
              <h3 id="prospects-title" className={groupTitle}>
                Your Next Calls
              </h3>
              <div role="group" aria-labelledby="prospects-title" className="grid grid-cols-2 gap-2 px-3 pb-4 sm:px-5 xl:grid-cols-3">
                {(all ? prospects : prospects.slice(0, FIRST_PROSPECTS)).map((p) => {
                  const TileIcon = iconOf(p);
                  return (
                    <label key={p.bookingId} className={cn(tile, "min-h-16 items-center gap-2.5 rounded-pw-10 px-3 py-2")}>
                      <input type="radio" name="who" value={p.bookingId} checked={p === prospect} onChange={() => setPick({ bookingId: p.bookingId })} className="sr-only" />
                      <TileIcon className="size-5 shrink-0" aria-hidden="true" />
                      <span className="flex min-w-0 flex-col">
                        <span className="text-sm leading-snug font-bold break-words text-pw-ink">{p.business}</span>
                        <span className="text-xs text-pw-ink3">
                          <LocalTime iso={p.startsAt} />
                        </span>
                      </span>
                    </label>
                  );
                })}
                {!all && prospects.length > FIRST_PROSPECTS && (
                  <button type="button" onClick={() => showAll(true)} className="cursor-pointer justify-self-start text-sm font-bold text-pw-ink underline">
                    Show {prospects.length - FIRST_PROSPECTS} More
                  </button>
                )}
              </div>
              <h3 id="any-title" className={groupTitle}>
                Any Industry
              </h3>
            </>
          )}
          <div role="group" aria-label="Any Industry" className="grid grid-cols-3 gap-2 px-3 pb-3 sm:px-5 sm:pb-5">
            {[...PRACTICE_INDUSTRIES, { id: "surprise", name: "Surprise Me" } as const].map((i) => {
              const TileIcon = i.id === "surprise" ? Shuffle : INDUSTRY_ICONS[i.id];
              const found = best[i.name];
              return (
                <label key={i.id} className={cn(tile, "min-h-20 flex-col items-center justify-center gap-1.5 rounded-pw-10 px-1 py-2 text-center sm:min-h-16 sm:flex-row sm:justify-start sm:gap-2.5 sm:px-3 sm:text-left")}>
                  <input type="radio" name="who" value={i.id} checked={pick === i.id} onChange={() => setPick(i.id)} className="sr-only" />
                  <TileIcon className="size-5 shrink-0" aria-hidden="true" />
                  <span className="flex min-w-0 flex-col">
                    <span className="text-xs leading-tight font-bold text-pw-ink sm:text-sm sm:leading-snug">{i.name}</span>
                    {found !== undefined && <span className="text-xs text-pw-ink3">Best: {found} Of 5</span>}
                  </span>
                </label>
              );
            })}
          </div>
        </div>
      </Panel>

      <Panel aria-labelledby="owner-title" className="flex flex-col items-center justify-center gap-4 px-4 py-5 text-center text-pw-ink sm:px-5">
        <div className="relative flex size-40 items-center justify-center" aria-hidden="true">
          <Aura
            size="lg"
            state="listening"
            themeMode={appearance.mode === "light" ? "light" : "dark"}
            className="absolute inset-0 h-full [mask-image:radial-gradient(closest-side,black_85%,transparent)]"
          />
          <Icon className="relative size-9" />
        </div>
        <div className="flex flex-col gap-1">
          <h2 id="owner-title" className="m-0 font-serif text-2xl leading-tight font-medium">
            {prospect ? prospect.business : picked ? picked.name : "Any Industry"}
          </h2>
          <p className="m-0 text-sm text-pw-ink2">{prospect ? `Prepwon plays ${prospect.person}, from what the report found.` : MOODS[mood].text}</p>
        </div>
        {!prospect && (
          <div role="radiogroup" aria-label="Owner's Mood" className="grid w-full grid-cols-3 gap-2">
            {PRACTICE_MANNERS.map((m) => {
              const { icon: MoodIcon } = MOODS[m.id];
              return (
                <label key={m.id} className={cn(tile, "min-h-14 flex-col items-center justify-center gap-1 rounded-pw-8 px-1 py-2 text-sm font-bold")}>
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
