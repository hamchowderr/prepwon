"use client";

import { Bot, LoaderCircle, Monitor, VideoOff } from "lucide-react";
import { useState, useTransition } from "react";
import { LocalTime } from "@/components/app/local-time";
import { usePeek } from "@/components/app/peek";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";
import type { RowBot } from "@/lib/call-name";
import { cn } from "@/lib/utils";
import { addCallBot } from "./actions";

const PILL = "relative z-10 flex h-8 w-fit max-w-full shrink-0 items-center justify-center gap-1.5 rounded-full border-0 px-3 text-xs font-bold whitespace-nowrap";
const LOOK: Record<RowBot["state"], string> = {
  on: "bg-pw-good-bg text-pw-good",
  setup: "bg-pw-panel text-pw-ink2",
  none: "bg-pw-accent text-pw-on-accent",
  failed: "bg-pw-warn-bg text-pw-warn",
  computer: "bg-pw-good-bg text-pw-good",
  off: "bg-pw-panel text-pw-ink2",
};
const LABEL: Record<RowBot["state"], string> = { on: "Bot Scheduled", setup: "Setting Up Bot", none: "Add Bot", failed: "Retry Bot", computer: "On A Computer", off: "Not Recorded" };
const PAST_LABEL: Record<RowBot["state"], string> = { on: "Bot Was Scheduled", setup: "No Bot", none: "No Bot", failed: "Bot Failed", computer: "On A Computer", off: "Not Recorded" };

const icon = (state: RowBot["state"]) => (state === "computer" ? Monitor : state === "off" ? VideoOff : Bot);

/**
 * How a call is recorded, at the foot of its card. Add Bot (or Retry Bot, when
 * it failed) adds one with a click; Bot Scheduled says when it joins.
 * Another way to record is chosen in the card's menu.
 */
export function BotButton({ bookingId, name, bot, open: canChange }: { bookingId: string; name: string; bot: RowBot; open: boolean }) {
  const { open: shown, pointed, hover, onOpenChange: setShown } = usePeek();
  const [error, setError] = useState<string | null>(null);
  const [adding, startAdding] = useTransition();
  const canAdd = bot.state === "none" || bot.state === "failed";

  const Icon = icon(bot.state);

  if (!canChange) {
    return (
      <span className={cn(PILL, bot.state === "failed" ? LOOK.failed : "bg-pw-panel text-pw-ink3")}>
        <Icon className="size-4 shrink-0" aria-hidden="true" />
        {PAST_LABEL[bot.state]}
      </span>
    );
  }

  const add = () =>
    startAdding(async () => {
      const added = await addCallBot(bookingId);
      setError("error" in added ? added.error : null);
      setShown("error" in added);
    });

  return (
    <Popover open={shown} onOpenChange={setShown}>
      <PopoverAnchor asChild>
        <button
          type="button"
          disabled={adding}
          {...(canAdd ? {} : hover)}
          onClick={() => (canAdd ? add() : setShown(!shown || pointed.current))}
          className={cn(PILL, "cursor-pointer hover:brightness-110", LOOK[bot.state])}
        >
          {adding ? <LoaderCircle className="size-4 shrink-0 animate-spin" aria-hidden="true" /> : <Icon className="size-4 shrink-0" aria-hidden="true" />}
          {adding ? (
            "Adding"
          ) : bot.joinAt ? (
            <span>
              Bot Joins <LocalTime iso={bot.joinAt} withDate={false} />
            </span>
          ) : (
            LABEL[bot.state]
          )}
          <span className="sr-only">: {name}</span>
        </button>
      </PopoverAnchor>
      <PopoverContent
        align="center"
        {...(canAdd ? {} : hover)}
        onOpenAutoFocus={(e) => pointed.current && e.preventDefault()}
        onCloseAutoFocus={(e) => pointed.current && e.preventDefault()}
        aria-label={`Meeting bot: ${name}`}
        className="flex w-72 flex-col gap-3 p-4 text-sm"
      >
        {error && canAdd ? (
          <p role="alert" className="m-0 text-pw-warn">
            {error}
          </p>
        ) : bot.state === "setup" ? (
          <p className="m-0 text-pw-ink2">The bot for this call is being set up.</p>
        ) : bot.state === "computer" || bot.state === "off" ? (
          <p className="m-0 text-pw-ink2">{bot.state === "computer" ? "This call is recorded on a computer, so no bot joins." : "This call is not recorded, and no bot joins."} To change it, open the menu at the top of this card.</p>
        ) : (
          <>
            <p className="m-0 font-semibold text-pw-ink">{bot.joinAt ? <>Bot Joins <LocalTime iso={bot.joinAt} /></> : "Bot Scheduled"}</p>
            <p className="m-0 text-pw-ink2">To stop it, open the menu at the top of this card and pick Don&apos;t Record.</p>
          </>
        )}
      </PopoverContent>
    </Popover>
  );
}
