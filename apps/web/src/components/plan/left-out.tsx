import type { LeftOutPicture, ProspectBlocks } from "@prepwon/domain";
import { AppWindow, Check, Heart, Megaphone, MessageCircle, Mic, Plus, Send, UserRound } from "lucide-react";
import type { ReactNode } from "react";

type Item = NonNullable<ProspectBlocks["leftOut"]>[number];

const paper = "rounded-xl bg-white shadow-[0_10px_24px_-14px_rgb(0_0_0/.45)]";

/** A line of writing nobody needs to read. */
const Line = ({ className }: { className: string }) => <span className={`block h-2 rounded-full bg-foreground/15 ${className}`} />;

/** Three adverts on top of each other. */
const Ads = () => (
  <div className="relative mx-auto h-full w-full max-w-72">
    <span className={`absolute inset-x-4 top-1 h-32 rotate-6 ${paper}`} />
    <span className={`absolute inset-x-3 top-3 h-32 -rotate-4 ${paper}`} />
    <div className={`absolute inset-x-0 top-6 p-4 ${paper}`}>
      <span className="flex items-center gap-3">
        <span className="grid size-11 place-items-center rounded-full bg-brand text-primary-foreground">
          <Megaphone className="size-5" />
        </span>
        <span className="grid flex-1 gap-2">
          <Line className="w-3/4" />
          <Line className="w-1/2" />
        </span>
        <span className="self-start rounded-md border-2 px-1.5 text-sm font-bold">Ad</span>
      </span>
      <Line className="mt-4 w-full" />
      <span className="mt-4 block rounded-lg bg-hot py-2 text-center font-bold text-hot-ink">Call Now</span>
    </div>
  </div>
);

/** A page in a browser. */
const Website = () => (
  <div className={`mx-auto flex h-full w-full max-w-80 flex-col overflow-hidden ${paper}`}>
    <span className="flex items-center gap-1.5 border-b-2 px-3 py-2.5">
      {[0, 1, 2].map((i) => (
        <span key={i} className="size-2.5 rounded-full bg-foreground/20" />
      ))}
      <span className="ml-2 h-4 flex-1 rounded-full bg-tint" />
    </span>
    <span className="flex flex-1 flex-col justify-center gap-2 bg-brand px-4">
      <span className="h-3 w-3/5 rounded-full bg-primary-foreground" />
      <span className="h-2 w-2/5 rounded-full bg-primary-foreground/50" />
      <span className="mt-1 h-5 w-20 rounded-md bg-hot" />
    </span>
    <span className="grid grid-cols-3 gap-2.5 p-3">
      {[0, 1, 2].map((i) => (
        <span key={i} className="grid gap-1.5">
          <span className="h-9 rounded-md bg-brand/20" />
          <Line className="w-4/5" />
        </span>
      ))}
    </span>
  </div>
);

/** A desk phone, its handset beside the keys. */
const Phone = () => (
  <div className="mx-auto flex h-full w-full max-w-64 items-center">
    <div className="flex w-full gap-4 rounded-2xl bg-brand p-4 shadow-[0_10px_24px_-14px_rgb(0_0_0/.6)]">
      <span className="relative w-12 shrink-0 rounded-2xl bg-foreground/35">
        <span className="absolute inset-x-1 top-1 h-11 rounded-xl bg-white" />
        <span className="absolute inset-x-3 inset-y-4 bg-white" />
        <span className="absolute inset-x-1 bottom-1 h-11 rounded-xl bg-white" />
      </span>
      <span className="grid flex-1 gap-2.5">
        <span className="flex h-9 items-center justify-end rounded-md bg-brand-soft px-2.5 text-lg font-bold text-brand-text tabular-nums">9:41</span>
        <span className="grid grid-cols-3 gap-1.5 text-center text-sm font-bold text-foreground">
          {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((k) => (
            <span key={k} className="rounded-md bg-white py-0.5">
              {k}
            </span>
          ))}
        </span>
      </span>
    </div>
  </div>
);

const WAVE = [30, 55, 85, 45, 100, 65, 90, 40, 70, 50, 25];

/** A voice that answers by itself. */
const Assistant = () => (
  <div className="mx-auto flex h-full w-full max-w-72 flex-col justify-center gap-4">
    <div className="flex items-center gap-4 rounded-2xl bg-brand p-4">
      <span className="grid size-13 shrink-0 place-items-center rounded-full bg-hot text-hot-ink">
        <Mic className="size-6" />
      </span>
      <span className="flex h-13 flex-1 items-center justify-between">
        {WAVE.map((h, i) => (
          <span key={i} className="w-1.5 rounded-full bg-primary-foreground" style={{ height: `${h}%` }} />
        ))}
      </span>
    </div>
    <span className={`mr-8 px-4 py-2.5 font-medium ${paper}`}>Hi, how can I help?</span>
  </div>
);

/** The team, with a chair for one more. */
const Hire = () => (
  <div className="mx-auto grid h-full w-full max-w-72 grid-cols-3 items-center gap-3">
    {[0, 1].map((i) => (
      <span key={i} className={`grid h-36 content-center justify-items-center gap-4 px-2 ${paper}`}>
        <span className="grid size-14 place-items-center rounded-full bg-brand text-primary-foreground">
          <UserRound className="size-7" />
        </span>
        <Line className="w-12" />
      </span>
    ))}
    <span className="grid h-36 content-center justify-items-center gap-3 rounded-xl border-2 border-dashed border-hot bg-white/60 px-2 text-center">
      <span className="grid size-14 place-items-center rounded-full bg-hot text-hot-ink">
        <Plus className="size-7" />
      </span>
      <span className="text-sm leading-tight font-bold">One More</span>
    </span>
  </div>
);

/** One more program to sign in to. */
const Software = () => (
  <div className={`mx-auto flex h-full w-full max-w-80 overflow-hidden ${paper}`}>
    <span className="flex w-14 shrink-0 flex-col items-center gap-3.5 bg-brand py-4 text-primary-foreground">
      <AppWindow className="size-6" />
      {[0, 1, 2, 3].map((i) => (
        <span key={i} className={`h-2 w-7 rounded-full ${i === 0 ? "bg-hot" : "bg-primary-foreground/35"}`} />
      ))}
    </span>
    <span className="flex flex-1 flex-col gap-3 p-4">
      <span className="grid grid-cols-3 gap-2">
        {["bg-brand/20", "bg-brand/20", "bg-hot"].map((c, i) => (
          <span key={i} className={`h-9 rounded-md ${c}`} />
        ))}
      </span>
      <span className="flex flex-1 items-end gap-2 border-b-2">
        {[40, 65, 50, 80, 60, 95].map((h, i) => (
          <span key={i} className="flex-1 rounded-t-sm bg-brand" style={{ height: `${h}%` }} />
        ))}
      </span>
      <Line className="w-2/3" />
    </span>
  </div>
);

/** A post on a feed. */
const Social = () => (
  <div className={`mx-auto flex h-full w-full max-w-60 flex-col gap-3 p-3.5 ${paper}`}>
    <span className="flex items-center gap-2.5">
      <span className="size-8 rounded-full bg-brand" />
      <Line className="w-24" />
    </span>
    <span className="relative flex-1 overflow-hidden rounded-lg bg-brand/20">
      <span className="absolute top-3 right-4 size-7 rounded-full bg-hot" />
      <span className="absolute -bottom-10 -left-4 size-28 rotate-45 rounded-lg bg-brand" />
      <span className="absolute -right-2 -bottom-10 size-20 rotate-45 rounded-lg bg-brand/60" />
    </span>
    <span className="flex gap-3">
      <Heart className="size-5" />
      <MessageCircle className="size-5" />
      <Send className="size-5" />
    </span>
  </div>
);

/** The plan with its parts ticked, and one slip that is not on it. */
const Other = () => (
  <div className="relative mx-auto h-full w-full max-w-72">
    <span className={`absolute top-0 left-0 grid h-full w-3/5 content-center gap-4 p-4 ${paper}`}>
      {["w-full", "w-4/5", "w-11/12"].map((w) => (
        <span key={w} className="flex items-center gap-3">
          <span className="grid size-7 shrink-0 place-items-center rounded-md bg-brand text-primary-foreground">
            <Check className="size-4" />
          </span>
          <Line className={w} />
        </span>
      ))}
    </span>
    <span className="absolute right-0 bottom-3 grid w-1/2 rotate-6 gap-2.5 rounded-xl border-2 border-dashed border-hot bg-white p-4">
      <Line className="w-full" />
      <Line className="w-2/3" />
    </span>
  </div>
);

const PICTURE: Record<LeftOutPicture, () => ReactNode> = { ads: Ads, website: Website, phone: Phone, assistant: Assistant, hire: Hire, software: Software, social: Social, other: Other };

/** What the agency chose not to sell them, each with a picture of it. One alone sits beside its picture, so the row is always full. */
export function LeftOut({ items }: { items: Item[] }) {
  const alone = items.length === 1;
  return (
    <div className={`mt-7 grid gap-8 md:gap-6 ${["", "", "md:grid-cols-2", "md:grid-cols-3"][items.length]}`}>
      {items.map((x) => {
        const Draw = PICTURE[x.picture ?? "other"];
        return (
          <div key={x.name} className={alone ? "grid gap-4 md:grid-cols-2 md:items-center md:gap-12" : ""}>
            <div aria-hidden="true" data-picture={x.picture ?? "other"} className="h-60 rounded-2xl bg-tint p-6">
              <Draw />
            </div>
            <div className="min-w-0">
              <h3 className={`mb-0 text-xl font-bold break-words ${alone ? "mt-0 md:text-3xl" : "mt-4"}`}>{x.name}</h3>
              <p className={`mt-1 mb-0 text-muted-foreground ${alone ? "md:mt-3 md:text-lg" : ""}`}>{x.why}</p>
            </div>
          </div>
        );
      })}
    </div>
  );
}
