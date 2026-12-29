"use client";

import type { ProspectBlocks } from "@prepwon/domain";
import { CalendarCheck, Check } from "lucide-react";
import { type ReactNode, useState } from "react";
import { H } from "@/components/plan/parts";
import { Bubble, BubbleContent } from "@/components/ui/bubble";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";

type Demo = NonNullable<ProspectBlocks["tryIt"]>[number];
type OnBook = (slot: string | null) => void;

/** Example times. Weekdays only: a date would be past by the time some owners read the page. */
const DAYS = [
  { short: "Tue", day: "Tuesday", times: ["8:00 AM", "11:00 AM", "3:00 PM"] },
  { short: "Wed", day: "Wednesday", times: ["10:00 AM", "1:00 PM", "4:00 PM"] },
  { short: "Thu", day: "Thursday", times: ["9:00 AM", "12:00 PM", "2:00 PM"] },
];
const OFFERED = ["Tuesday at 11:00 AM", "Thursday at 2:00 PM"];

function Phone({ business, title, children }: { business: string; title: "Text Message" | "Online Booking"; children: ReactNode }) {
  return (
    <div className={`mx-auto flex w-full max-w-80 flex-col overflow-hidden rounded-[2.4rem] border-[9px] border-foreground bg-white shadow-[0_30px_60px_-30px_rgb(0_0_0/.45)] ${title === "Text Message" ? "min-h-[26rem]" : "min-h-[29rem]"}`}>
      <div className="bg-brand px-5 pt-5 pb-4 text-primary-foreground">
        <strong className="block text-lg leading-tight break-words">{business}</strong>
        <span className="text-sm text-brand-soft">{title}</span>
      </div>
      {children}
    </div>
  );
}

const Again = ({ onClick }: { onClick: () => void }) => (
  <Button variant="secondary" className="mt-auto h-11 w-full" onClick={onClick}>
    Start Again
  </Button>
);

function TextPhone({ demo, business, onBook }: { demo: Extract<Demo, { kind: "text" }>; business: string; onBook: OnBook }) {
  const [pick, setPick] = useState<string | null>(null);
  const answer = (value: string | null) => {
    setPick(value);
    if (!demo.replies) onBook(value);
  };
  const said = "rounded-2xl px-4 py-2.5 text-[15px] leading-snug";
  return (
    <Phone business={business} title="Text Message">
      <div className="flex flex-1 flex-col gap-2.5 p-4">
        <Bubble variant="secondary" className="max-w-[88%]">
          <BubbleContent className={said}>{demo.message}</BubbleContent>
        </Bubble>
        {pick === null ? (
          <div className="mt-auto grid gap-2">
            {(demo.replies ?? OFFERED).map((r) => (
              <Button key={r} variant="outline" className="h-auto min-h-12 border-2 text-base whitespace-normal" onClick={() => answer(r)}>
                {r}
              </Button>
            ))}
          </div>
        ) : (
          <>
            <Bubble align="end" className="max-w-[88%] animate-in fade-in slide-in-from-bottom-2">
              <BubbleContent className={said}>{pick}</BubbleContent>
            </Bubble>
            <Bubble role="status" variant="secondary" className="max-w-[88%] animate-in fill-mode-both delay-500 fade-in slide-in-from-bottom-2">
              <BubbleContent className={said}>{demo.answer}</BubbleContent>
            </Bubble>
            <Again onClick={() => answer(null)} />
          </>
        )}
      </div>
    </Phone>
  );
}

function BookingPhone({ demo, business, onBook }: { demo: Extract<Demo, { kind: "booking" }>; business: string; onBook: OnBook }) {
  const [day, setDay] = useState(0);
  const [time, setTime] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const { day: name, times } = DAYS[day]!;
  const slot = `${name} at ${time}`;
  if (done)
    return (
      <Phone business={business} title="Online Booking">
        <div className="flex flex-1 flex-col p-5 text-center">
          <div role="status" className="my-auto">
            <span className="mx-auto grid size-16 place-items-center rounded-full bg-hot text-hot-ink">
              <Check className="size-8" />
            </span>
            <p className="mt-5 mb-1 text-xl font-bold">You Are Booked</p>
            <p className="m-0 text-muted-foreground">{slot}</p>
          </div>
          <Again
            onClick={() => {
              setDone(false);
              setTime(null);
              onBook(null);
            }}
          />
        </div>
      </Phone>
    );
  const option = "cursor-pointer rounded-xl border-2 border-border bg-white font-semibold aria-pressed:border-brand";
  return (
    <Phone business={business} title="Online Booking">
      <div className="flex flex-1 flex-col gap-4 p-5">
        <p className="m-0 font-semibold break-words">{demo.what}</p>
        <div role="group" aria-label="Day" className="grid grid-cols-3 gap-2">
          {DAYS.map((d, i) => (
            <button
              key={d.day}
              type="button"
              aria-label={d.day}
              aria-pressed={i === day}
              className={`h-12 aria-pressed:bg-tint ${option}`}
              onClick={() => {
                setDay(i);
                setTime(null);
              }}
            >
              {d.short}
            </button>
          ))}
        </div>
        <div role="group" aria-label="Time" className="grid gap-2">
          {times.map((t) => (
            <button key={t} type="button" aria-pressed={t === time} className={`h-12 aria-pressed:bg-brand aria-pressed:text-primary-foreground ${option}`} onClick={() => setTime(t)}>
              {t}
            </button>
          ))}
        </div>
        <Button
          className="mt-auto h-12 text-base font-bold"
          disabled={!time}
          onClick={() => {
            setDone(true);
            onBook(slot);
          }}
        >
          {time ? "Book This Time" : "Pick A Time"}
        </Button>
      </div>
    </Phone>
  );
}

/** One service's example on a phone. */
export function DemoPhone({ demo, business, onBook = () => {} }: { demo: Demo; business: string; onBook?: OnBook }) {
  return demo.kind === "text" ? <TextPhone demo={demo} business={business} onBook={onBook} /> : <BookingPhone demo={demo} business={business} onBook={onBook} />;
}

/** The owner tries a service as one of their customers. It all happens on this page: nothing is sent or booked. */
export function TryIt({ demos, business }: { demos: Demo[]; business: string }) {
  const [at, setAt] = useState<string>(demos[0]!.kind);
  const [slot, setSlot] = useState<string | null>(null);
  const demo = demos.find((d) => d.kind === at) ?? demos[0]!;
  const books = demo.kind === "booking" || !demo.replies;
  return (
    <div className="grid gap-8 md:grid-cols-[1.15fr_1fr] md:items-center md:gap-12">
      <div className="min-w-0">
        <H>Try It As Your Customer</H>
        {demos.length > 1 && (
          <Tabs
            value={demo.kind}
            onValueChange={(v) => {
              setAt(v);
              setSlot(null);
            }}
            className="mt-5"
          >
            <TabsList className="grid h-auto w-full max-w-md grid-cols-2 group-data-[orientation=horizontal]/tabs:h-auto">
              {demos.map((d) => (
                <TabsTrigger key={d.kind} value={d.kind} className="min-h-11 text-base whitespace-normal">
                  {d.service}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
        )}
        <p className="mt-5 mb-0 max-w-md text-lg text-muted-foreground">
          {demos.length > 1 ? "" : `This is ${demo.service}. `}
          {books ? "Pick a time on the phone, the way your customer would." : "Answer on the phone, the way your customer would."} Nothing is sent or booked.
        </p>
        {books && (
          <div aria-live="polite" className={`mt-6 flex max-w-md items-center gap-4 rounded-xl border-2 px-5 py-4 transition-colors duration-300 ${slot ? "border-hot bg-hot/20" : "border-dashed"}`}>
            <CalendarCheck className={`size-7 flex-none ${slot ? "text-brand-text" : "text-muted-foreground"}`} />
            <span>
              <strong className="block">On Your Schedule</strong>
              <span className={slot ? "" : "text-muted-foreground"}>{slot ?? "Empty until your customer picks a time"}</span>
            </span>
          </div>
        )}
      </div>
      <DemoPhone demo={demo} business={business} onBook={setSlot} />
    </div>
  );
}
