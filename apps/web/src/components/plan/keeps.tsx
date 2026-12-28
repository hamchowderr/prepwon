import { KEEP_KEYS, KEEP_QUESTIONS, type KeepKey, type ProspectBlocks } from "@prepwon/domain";
import { Download, Folder, KeyRound, Moon, UserRound } from "lucide-react";
import type { ReactNode } from "react";
import { Line, paper, Pictured } from "@/components/plan/pictured";

type Item = NonNullable<ProspectBlocks["keeps"]>[number];

/** The sign-in to an account, and the key to it. */
const Accounts = () => (
  <div className="relative mx-auto flex h-full w-full max-w-60 items-center">
    <div className={`grid w-full gap-3 p-4 ${paper}`}>
      <span className="flex items-center gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-brand text-primary-foreground">
          <UserRound className="size-5" />
        </span>
        <Line className="w-3/5" />
      </span>
      <span className="flex h-8 items-center rounded-md border-2 px-2.5">
        <Line className="w-1/2" />
      </span>
      <span className="flex h-8 items-center gap-1.5 rounded-md border-2 px-2.5">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <span key={i} className="size-2 rounded-full bg-foreground" />
        ))}
      </span>
    </div>
    <span className="absolute -right-2 bottom-1 grid size-14 rotate-12 place-items-center rounded-full bg-hot text-hot-ink shadow-[0_8px_18px_-8px_rgb(0_0_0/.5)]">
      <KeyRound className="size-7" />
    </span>
  </div>
);

/** A folder of records on its way out. */
const Data = () => (
  <div className="mx-auto flex h-full w-full max-w-60 flex-col items-center justify-center">
    <span className={`relative z-0 -mb-5 grid w-3/4 gap-2 p-3 pb-7 ${paper}`}>
      {["w-full", "w-4/5", "w-11/12"].map((w) => (
        <span key={w} className="flex items-center gap-2">
          <span className="size-3 shrink-0 rounded-sm bg-brand/30" />
          <Line className={w} />
        </span>
      ))}
    </span>
    <span className="z-10 flex h-20 w-full items-center justify-between rounded-xl bg-brand px-4 text-primary-foreground shadow-[0_10px_24px_-14px_rgb(0_0_0/.6)]">
      <Folder className="size-8" />
      <span className="grid size-12 place-items-center rounded-full bg-hot text-hot-ink">
        <Download className="size-6" />
      </span>
    </span>
  </div>
);

/** A calendar with one day marked. */
const Cancel = () => (
  <div className="mx-auto flex h-full w-full max-w-56 items-center">
    <div className={`w-full overflow-hidden ${paper}`}>
      <span className="flex h-9 items-center justify-around bg-brand">
        <span className="h-4 w-2 rounded-full bg-white" />
        <span className="h-4 w-2 rounded-full bg-white" />
      </span>
      <span className="grid grid-cols-6 gap-1.5 p-3">
        {Array.from({ length: 24 }, (_, i) => (
          <span key={i} className={`h-5 rounded-sm ${i === 16 ? "bg-hot" : i > 16 ? "border-2 border-dashed border-foreground/20" : "bg-brand/20"}`} />
        ))}
      </span>
    </div>
  </div>
);

/** One of them asleep, the other at the phone. */
const Cover = () => (
  <div className="mx-auto grid h-full w-full max-w-60 grid-cols-2 items-center gap-3">
    <span className="relative grid h-36 content-center justify-items-center gap-4 rounded-xl border-2 border-dashed border-foreground/25">
      <span className="grid size-14 place-items-center rounded-full bg-foreground/20 text-white">
        <UserRound className="size-7" />
      </span>
      <Line className="w-12" />
      <Moon className="absolute top-2.5 right-2.5 size-5" />
    </span>
    <span className={`relative grid h-36 content-center justify-items-center gap-4 ${paper}`}>
      <span className="grid size-14 place-items-center rounded-full bg-brand text-primary-foreground">
        <UserRound className="size-7" />
      </span>
      <Line className="w-12" />
      <span className="absolute top-3 right-3 size-4 rounded-full bg-hot" />
    </span>
  </div>
);

const PICTURE: Record<KeepKey, () => ReactNode> = { accounts: Accounts, data: Data, cancel: Cancel, cover: Cover };

/** The agency's own answers, each under a picture of its question. The pictures never say what the answer is. */
export const Keeps = ({ items }: { items: Item[] }) => (
  <Pictured
    items={items.map(({ question, answer }) => {
      const key = KEEP_KEYS.find((k) => KEEP_QUESTIONS[k] === question) ?? "accounts";
      const Draw = PICTURE[key];
      return { title: question, text: answer, id: key, picture: <Draw /> };
    })}
  />
);
