"use client";

import { Bot, LoaderCircle, Plus, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { LocalTime } from "@/components/app/local-time";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";
import type { RowBot } from "@/lib/call-name";
import { cn } from "@/lib/utils";
import { addCallBot } from "./actions";

const CIRCLE = "relative flex size-8 shrink-0 items-center justify-center rounded-full";
const LOOK: Record<RowBot["state"], string> = {
  on: "bg-pw-good-bg text-pw-good",
  setup: "bg-pw-panel text-pw-ink2",
  none: "border border-dashed border-pw-ink3 text-pw-ink3",
  failed: "bg-pw-warn-bg text-pw-warn",
};

/**
 * A call's meeting bot as one icon: lit when a bot joins, dashed when none does.
 * Clicking a dashed or failed one adds a bot, asking for the meeting link when
 * the call has none; clicking a lit one says when it joins.
 */
export function BotButton({ bookingId, name, bot, open: canChange }: { bookingId: string; name: string; bot: RowBot; open: boolean }) {
  const [shown, setShown] = useState(false);
  const [askLink, setAskLink] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [adding, startAdding] = useTransition();
  const canAdd = bot.state === "none" || bot.state === "failed";

  if (!canChange) {
    const label = bot.state === "on" ? "Bot Was Scheduled" : bot.state === "failed" ? "Bot Failed" : "No Bot";
    return (
      <span role="img" aria-label={label} title={label} className={cn(CIRCLE, bot.state === "failed" ? LOOK.failed : "bg-pw-panel text-pw-ink3", bot.state === "none" && "opacity-50")}>
        <Bot className="size-4" aria-hidden="true" />
      </span>
    );
  }

  const add = (link?: string) =>
    startAdding(async () => {
      setError(null);
      const added = await addCallBot(bookingId, link);
      if ("ok" in added) {
        setAskLink(false);
        setShown(false);
        return;
      }
      setAskLink(Boolean(added.needsLink));
      setError(added.needsLink && link === undefined ? null : added.error);
      setShown(true);
    });

  const label = { on: "Bot Scheduled", setup: "Bot Being Set Up", none: "Add A Bot", failed: "Bot Failed, Try Again" }[bot.state];
  const Badge = bot.state === "failed" ? TriangleAlert : Plus;
  return (
    <Popover open={shown} onOpenChange={setShown}>
      <PopoverAnchor asChild>
        <button
          type="button"
          aria-label={`${label}: ${name}`}
          title={label}
          aria-haspopup="dialog"
          aria-expanded={shown}
          disabled={adding}
          onClick={() => (shown ? setShown(false) : canAdd ? add() : setShown(true))}
          className={cn(CIRCLE, "cursor-pointer hover:brightness-110", canAdd && "hover:border-pw-ink hover:text-pw-ink", LOOK[bot.state])}
        >
          {adding ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : <Bot className="size-4" aria-hidden="true" />}
          {canAdd && !adding && (
            <span aria-hidden="true" className="absolute -right-1 -bottom-1 flex size-3.5 items-center justify-center rounded-full bg-pw-surface">
              <Badge className="size-3" strokeWidth={3} />
            </span>
          )}
        </button>
      </PopoverAnchor>
      <PopoverContent align="end" aria-label={`Meeting bot: ${name}`} className="flex w-72 flex-col gap-3 p-4 text-sm">
        {canAdd ? (
          <>
            {error && (
              <p role="alert" className="m-0 text-pw-warn">
                {error}
              </p>
            )}
            {askLink ? (
              <form
                className="flex flex-col gap-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  add(String(new FormData(e.currentTarget).get("link") ?? ""));
                }}
              >
                <label className="flex flex-col gap-1.5 font-semibold text-pw-ink">
                  Meeting Link
                  <Input name="link" type="url" required autoFocus placeholder="Zoom, Google Meet or Teams" className="bg-pw-surface font-normal" />
                </label>
                <Button type="submit" size="sm" disabled={adding}>
                  Add Bot
                </Button>
              </form>
            ) : (
              <Button type="button" size="sm" disabled={adding} onClick={() => add()}>
                Try Again
              </Button>
            )}
          </>
        ) : bot.state === "setup" ? (
          <p className="m-0 text-pw-ink2">The bot for this call is being set up.</p>
        ) : (
          <>
            <p className="m-0 font-semibold text-pw-ink">{bot.joinAt ? <>Bot Joins <LocalTime iso={bot.joinAt} /></> : "Bot Scheduled"}</p>
            <p className="m-0 text-pw-ink2">
              To stop it, skip the meeting on your{" "}
              <Link href="/app/calendar" className="font-semibold text-pw-ink underline">
                Calendar
              </Link>
              .
            </p>
          </>
        )}
      </PopoverContent>
    </Popover>
  );
}
