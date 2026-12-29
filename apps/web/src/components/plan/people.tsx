"use client";

import type { ProspectBlocks, Scene } from "@prepwon/domain";
import { Check, MessageSquareText, Phone, PhoneMissed } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { H } from "@/components/plan/parts";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { besidePicture, COLUMNS, columnsFor } from "@/lib/plan-layout";

type Person = NonNullable<ProspectBlocks["people"]>[number];
type Capacity = NonNullable<ProspectBlocks["capacity"]>;
type SceneProps = { plan: boolean; capacity: Capacity | null; filled: number };

const HOLES = [5, 12, 15, 20];

/** Guessing at how the week looks, then one number on Monday. */
function NumberScene({ plan, capacity, filled }: SceneProps) {
  if (!plan)
    return (
      <div key="t" className="flex h-full animate-in flex-col justify-center duration-500 fade-in">
        <div className="grid grid-cols-5 gap-1.5 text-center text-sm text-muted-foreground">
          {["M", "T", "W", "T", "F"].map((d, i) => (
            <span key={i}>{d}</span>
          ))}
          {Array.from({ length: 25 }, (_, i) => (
            <span key={i} className={`grid h-7 place-items-center rounded-md border-2 text-base font-bold ${HOLES.includes(i) ? "border-dashed border-hot text-foreground" : "border-transparent bg-brand/20"}`}>
              {HOLES.includes(i) ? "?" : ""}
            </span>
          ))}
        </div>
      </div>
    );
  const taken = capacity && capacity.room - capacity.empty + filled;
  return (
    <div key="p" className="flex h-full animate-in flex-col justify-center gap-3 duration-500 fade-in zoom-in-95">
      <span className="text-center">
        <strong className="block text-4xl leading-none font-bold">Monday</strong>
      </span>
      <div className="rounded-2xl bg-brand p-4 text-primary-foreground">
        <span className="flex items-center gap-2 text-sm text-brand-soft">
          <MessageSquareText className="size-4" />
          Last week
        </span>
        <strong className="mt-1 block text-2xl leading-tight tabular-nums">{capacity ? `${taken} of ${capacity.room}` : "One number"}</strong>
        <span className="text-sm">{capacity ? `${capacity.unit.many} filled` : "How the week really went"}</span>
        <span className="mt-2.5 block h-2.5 overflow-hidden rounded-full bg-primary-foreground/25">
          <span className="block h-full rounded-full bg-hot transition-[width] duration-500" style={{ width: `${capacity ? (taken! / capacity.room) * 100 : 80}%` }} />
        </span>
      </div>
    </div>
  );
}

const SLIPS = [
  ["Call back", "-rotate-6 left-0 top-3"],
  ["Left a message", "rotate-3 right-0 top-0"],
  ["No answer", "rotate-6 left-3 top-20"],
  ["Try again Friday", "-rotate-3 right-1 top-18"],
  ["Call back", "-rotate-2 left-[24%] top-34"],
] as const;

/** A list where all but one took care of themselves. */
const ShortList = ({ done, left }: { done: string; left: string }) => (
  <ul key="p" className="m-0 flex h-full list-none flex-col justify-center gap-2 p-0">
    {[0, 1, 2].map((i) => (
      <li key={i} style={{ animationDelay: `${i * 90}ms` }} className="flex animate-in items-center gap-3 rounded-lg fill-mode-both px-3 py-1.5 text-muted-foreground duration-400 fade-in slide-in-from-left-3">
        <Check className="size-5 text-brand-text" />
        {done}
      </li>
    ))}
    <li className="mt-1 flex animate-in items-center gap-3 rounded-xl bg-hot fill-mode-both px-3 py-3 text-hot-ink text-lg font-bold delay-300 duration-400 fade-in slide-in-from-left-3">
      <Phone className="size-5" />
      {left}
    </li>
  </ul>
);

/** A desk of slips, then a list with one call left on it. */
function PileScene({ plan }: SceneProps) {
  if (plan) return <ShortList done="Taken care of" left="Needs a real call" />;
  return (
    <div key="t" className="relative h-full animate-in duration-500 fade-in">
      {SLIPS.map(([s, at], i) => (
        <span key={i} className={`absolute flex h-17 w-[47%] flex-col justify-between rounded-sm bg-[#ffe39c] p-2.5 text-[15px] leading-tight font-semibold shadow-[0_6px_12px_-6px_rgb(0_0_0/.4)] ${at}`}>
          {s}
          <span className="block h-0.5 w-3/4 bg-foreground/25" />
        </span>
      ))}
    </div>
  );
}

const HOURS = ["8:00", "9:00", "10:00", "11:00", "1:00", "2:00", "3:00", "4:00"];

/** A day with empty hours in it, then the same day full. */
function GapsScene({ plan }: SceneProps) {
  return (
    <div className="flex h-full flex-col justify-center gap-3">
      <div className="grid grid-cols-4 gap-1.5 text-center text-sm font-semibold">
        {HOURS.map((h, i) => {
          const gap = i === 2 || i === 6;
          return (
            <span key={h} className={`grid h-14 place-content-center rounded-lg border-2 transition-colors duration-500 ${gap ? (plan ? "border-hot bg-hot text-hot-ink" : "border-dashed border-hot") : "border-transparent bg-brand/20"}`}>
              {h}
              {gap && <span className="text-[13px] font-medium">{plan ? "Taken" : "Empty"}</span>}
            </span>
          );
        })}
      </div>
      <p key={plan ? "p" : "t"} className={`m-0 animate-in rounded-2xl px-4 py-2 leading-snug duration-500 fade-in ${plan ? "bg-brand text-primary-foreground" : "border-2 border-dashed text-muted-foreground"}`}>
        {plan ? "A full day" : "Waiting at 10:00, and again at 3:00"}
      </p>
    </div>
  );
}

/** Calls nobody could pick up, then the same calls answered. */
function PhoneScene({ plan }: SceneProps) {
  if (plan) return <ShortList done="Answered" left="Wants to talk to you" />;
  return (
    <ul key="t" className="m-0 flex h-full list-none animate-in flex-col justify-center gap-2 p-0 duration-500 fade-in">
      {["9:42", "11:15", "1:30", "4:05"].map((t) => (
        <li key={t} className="flex items-center gap-3 rounded-xl border-2 border-dashed border-hot px-3 py-2 font-semibold">
          <PhoneMissed className="size-5" />
          Missed call
          <span className="ml-auto font-normal text-muted-foreground tabular-nums">{t}</span>
        </li>
      ))}
    </ul>
  );
}

const SCENE: Record<Scene, (p: SceneProps) => ReactNode> = { number: NumberScene, pile: PileScene, gaps: GapsScene, phone: PhoneScene };

/** Each person's day, today and with the plan. It turns once by itself when first seen, so nobody has to find the switch. */
export function People({ people, capacity, filled }: { people: Person[]; capacity: Capacity | null; filled: number }) {
  const [plan, setPlan] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const touched = useRef(false);
  useEffect(() => {
    if (!box.current || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let timer = 0;
    const seen = new IntersectionObserver(
      ([e]) => {
        if (!e?.isIntersecting) return;
        seen.disconnect();
        timer = window.setTimeout(() => !touched.current && setPlan(true), 2200);
      },
      { threshold: 0.3 },
    );
    seen.observe(box.current);
    return () => {
      seen.disconnect();
      clearTimeout(timer);
    };
  }, []);
  // One person, or ones with very different amounts to say, sit beside their picture and fill the row.
  const columns = columnsFor(people.map((p) => p.stops + p.starts));
  const beside = columns === 1;
  const tab = "text-base data-[state=active]:bg-brand data-[state=active]:text-primary-foreground";
  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        <H>What Changes For Each Person</H>
        <Tabs
          value={plan ? "plan" : "today"}
          // Choosing the one already shown changes nothing, but still means: leave it here.
          onPointerDownCapture={() => {
            touched.current = true;
          }}
          onKeyDownCapture={() => {
            touched.current = true;
          }}
          onValueChange={(v) => setPlan(v === "plan")}
          className="w-full lg:w-auto"
        >
          <TabsList aria-label="Show" className="w-full bg-white group-data-[orientation=horizontal]/tabs:h-12 lg:w-72">
            <TabsTrigger value="today" className={tab}>
              Today
            </TabsTrigger>
            <TabsTrigger value="plan" className={tab}>
              With This Plan
            </TabsTrigger>
          </TabsList>
        </Tabs>
      </div>
      <div ref={box} className={`mt-7 grid gap-8 md:gap-6 ${COLUMNS[columns]}`}>
        {people.map((p) => {
          const Draw = SCENE[p.scene];
          return (
            <div key={p.role} className={beside ? besidePicture : ""}>
              <div aria-hidden="true" className="h-60 rounded-2xl bg-white p-5">
                <Draw plan={plan} capacity={capacity} filled={filled} />
              </div>
              <div className={`min-w-0 ${beside ? "md:text-xl" : ""}`}>
                <h3 className={`mb-0 text-xl font-bold break-words ${beside ? "mt-0 md:text-3xl" : "mt-4"}`}>{p.who}</h3>
                <p className={`mt-1 mb-0 break-words transition-colors duration-500 ${plan ? "text-muted-foreground" : "font-medium"}`}>
                  <span className="font-bold">Stops: </span>
                  {p.stops}
                </p>
                <p className={`mt-1 mb-0 break-words transition-colors duration-500 ${plan ? "font-medium" : "text-muted-foreground"}`}>
                  <span className="font-bold text-brand-text">Starts: </span>
                  {p.starts}
                </p>
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}
