"use client";

import { PRACTICE_INDUSTRIES, PRACTICE_MANNERS, type PracticeIndustry, type PracticeManner } from "@prepwon/domain";
import { MessageCircle, Phone, Shuffle, ThumbsDown, Timer, type LucideIcon } from "lucide-react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { useAppearance } from "@/components/app/appearance";
import { INDUSTRY_ICONS } from "@/components/app/industry-icons";
import { Panel, PanelHead, primaryAction } from "@/components/app/parts";
import { startOnArrival } from "@/lib/practice-start";
import { cn } from "@/lib/utils";

// Drawn with WebGL, so only in the browser.
const Aura = dynamic(() => import("@/components/agents-ui/agent-audio-visualizer-aura").then((m) => m.AgentAudioVisualizerAura), { ssr: false });

const MOODS: Record<PracticeManner, { icon: LucideIcon; text: string }> = {
  vague: { icon: MessageCircle, text: "Talks freely, but skips exact numbers." },
  busy: { icon: Timer, text: "In a hurry, with short answers." },
  burned: { icon: ThumbsDown, text: "Paid an agency before, and it went badly." },
};

const tile =
  "relative flex min-w-0 cursor-pointer border border-pw-line text-pw-ink2 transition-colors hover:bg-pw-panel has-checked:border-pw-accent has-checked:bg-pw-hl has-checked:text-pw-ink has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-pw-accent";

/** Any of the industries, or one picked for the rep. */
type Pick = PracticeIndustry | "surprise";

/** Who to call: every industry on one side, and the owner about to pick up on the other. */
export function PracticePicker({
  industry,
  mood: lastMood,
  best,
}: {
  industry: PracticeIndustry;
  mood: PracticeManner;
  /** The most numbers this rep has found on one call, by industry name. */
  best: Record<string, number>;
}) {
  const router = useRouter();
  const { appearance } = useAppearance();
  const [pick, setPick] = useState<Pick>(industry);
  const [mood, setMood] = useState<PracticeManner>(lastMood);
  const [going, go] = useTransition();
  // A start that never reached its call must not start a later one.
  useEffect(() => startOnArrival(null), []);

  const picked = PRACTICE_INDUSTRIES.find((i) => i.id === pick);
  const Icon = pick === "surprise" ? Shuffle : INDUSTRY_ICONS[pick];
  const call = () => {
    const id = pick === "surprise" ? PRACTICE_INDUSTRIES[Math.floor(Math.random() * PRACTICE_INDUSTRIES.length)]!.id : pick;
    const address = `/app/practice/industry?industry=${id}&mood=${mood}`;
    startOnArrival(address);
    go(() => router.push(address));
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1.7fr)_minmax(19rem,1fr)]">
      <Panel>
        <PanelHead id="industry-title" title="Who Do You Want To Call?" />
        <div role="radiogroup" aria-labelledby="industry-title" className="grid grid-cols-3 gap-2 px-3 pb-3 sm:px-5 sm:pb-5">
          {[...PRACTICE_INDUSTRIES, { id: "surprise", name: "Surprise Me" } as const].map((i) => {
            const TileIcon = i.id === "surprise" ? Shuffle : INDUSTRY_ICONS[i.id];
            const found = best[i.name];
            return (
              <label key={i.id} className={cn(tile, "min-h-20 flex-col items-center justify-center gap-1.5 rounded-pw-10 px-1 py-2 text-center sm:min-h-16 sm:flex-row sm:justify-start sm:gap-2.5 sm:px-3 sm:text-left")}>
                <input type="radio" name="industry" value={i.id} checked={pick === i.id} onChange={() => setPick(i.id)} className="sr-only" />
                <TileIcon className="size-5 shrink-0" aria-hidden="true" />
                <span className="flex min-w-0 flex-col">
                  <span className="text-xs leading-tight font-bold text-pw-ink sm:text-sm sm:leading-snug">{i.name}</span>
                  {found !== undefined && <span className="text-xs text-pw-ink3">Best: {found} Of 5</span>}
                </span>
              </label>
            );
          })}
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
            {picked ? picked.name : "Any Industry"}
          </h2>
          <p className="m-0 text-sm text-pw-ink2">{MOODS[mood].text}</p>
        </div>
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
        <button type="button" onClick={call} disabled={going} className={cn(primaryAction, "min-h-12 w-full text-base")}>
          <Phone className="size-4" aria-hidden="true" />
          {going ? "Starting…" : "Start The Call"}
        </button>
        <p className="m-0 text-xs text-pw-ink3">You talk to an AI playing the owner. What you both say is saved as text, with no audio, and the call ends at 15 minutes.</p>
      </Panel>
    </div>
  );
}
