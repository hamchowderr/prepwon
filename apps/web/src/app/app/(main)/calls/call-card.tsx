"use client";

import { STAGE_NAMES } from "@prepwon/domain";
import { CircleHelp, Clock, Eye, FileText, Mail, MessageSquareText, Mic, RefreshCw, Target, TriangleAlert, Trophy, User } from "lucide-react";
import Link from "next/link";
import { useRef, useState, useSyncExternalStore } from "react";
import { LocalTime } from "@/components/app/local-time";
import { GuestAvatar } from "@/components/app/guest-avatar";
import { initials } from "@/components/app/nav";
import { Chip } from "@/components/app/parts";
import { Peek } from "@/components/app/peek";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { CARD_PROBLEMS, type CallFacts, type CallPeek, startsIn } from "@/lib/call-card";
import type { CardShape } from "@/lib/call-fit";
import type { CallOwner, CallRowData, RecordBy, RowBot } from "@/lib/call-name";
import { LEVER_NAMES } from "@/lib/levers";
import { STAGE_TONES } from "@/lib/stage";
import { cn } from "@/lib/utils";
import { BotButton } from "./bot-button";
import { CallMenu } from "./call-menu";

/** A card's data, its bot (null for a cancelled call), and its report chip drawn on the server. */
export type CallRow = CallRowData & { person: string | null; facts: CallFacts; bot: RowBot | null; chips: React.ReactNode };

type Icon = typeof Clock;

const money = (n: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(Math.round(n));
/** A plain date, like a next step's, which has no time zone. */
const day = (date: string) => new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" }).format(new Date(date));

const PLATFORM_LOGO: Record<string, string> = { Zoom: "/logos/zoom.svg", "Google Meet": "/logos/google-meet.svg", "Microsoft Teams": "/logos/microsoft-teams.svg" };

/** Whose call it is, as a small circle with their initials; your own are in the accent colour. */
function OwnerIcon({ owner }: { owner: CallOwner }) {
  const label = owner.you ? "Your Call" : `${owner.name}'s Call`;
  return (
    <Avatar size="sm" role="img" aria-label={label} title={label} className="relative z-10">
      <AvatarFallback className={cn("text-[0.625rem] font-bold", owner.you ? "bg-pw-accent text-pw-on-accent" : "bg-pw-hl text-pw-ink")}>{initials(owner.name)}</AvatarFallback>
    </Avatar>
  );
}

const everyMinute = (tick: () => void) => {
  const timer = setInterval(tick, 60_000);
  return () => clearInterval(timer);
};

function StartsIn({ iso }: { iso: string }) {
  return useSyncExternalStore(
    everyMinute,
    () => startsIn(iso, Date.now()),
    () => "\u00a0",
  );
}

function Line({ icon: I, children }: { icon: Icon; children: React.ReactNode }) {
  return (
    <span className="flex min-w-0 items-center gap-1.5 text-sm text-pw-ink2">
      <I className="size-4 shrink-0 text-pw-ink3" aria-hidden="true" />
      <span className="truncate">{children}</span>
    </span>
  );
}

interface Item {
  id: string;
  icon: Icon;
  count?: number;
  label: string;
  tone?: "good" | "warn";
  body: (peek: CallPeek) => React.ReactNode;
}

const plural = (n: number, one: string) => (n === 1 ? one : `${one}s`);
const list = (items: string[]) => (
  <ul className="m-0 flex list-disc flex-col gap-1.5 pl-4">
    {items.map((i) => (
      <li key={i}>{i}</li>
    ))}
  </ul>
);
const times = (items: string[]) => (
  <ul className="m-0 flex list-none flex-col gap-1 p-0">
    {items.map((at) => (
      <li key={at}>
        <LocalTime iso={at} />
      </li>
    ))}
  </ul>
);

function itemsOf({ facts, group }: CallRow, dense: boolean): Item[] {
  if (group === "cancelled") return [];
  const past = group === "past";
  const { followUp } = facts;
  const items: (Item | false | null)[] = [
    !past && facts.questions > 0 && { id: "questions", icon: CircleHelp, count: facts.questions, label: plural(facts.questions, "Question"), body: (p) => list(p.questions) },
    !past && facts.problems > (dense ? 0 : CARD_PROBLEMS) && { id: "problems", icon: TriangleAlert, count: facts.problems, label: plural(facts.problems, "Problem"), body: (p) => list(p.problems) },
    !past &&
      facts.practice > 0 && {
        id: "practice",
        icon: Mic,
        count: facts.practice,
        label: plural(facts.practice, "Practice Call"),
        body: (p) => times(p.practice.map((c) => c.at)),
      },
    past &&
      facts.notes !== null && {
        id: "notes",
        icon: FileText,
        label: facts.notes === "ready" ? "Notes Ready" : facts.notes === "failed" ? "Notes Failed" : "Writing Notes",
        tone: facts.notes === "failed" ? "warn" : undefined,
        body: (p) =>
          p.notes ? (
            <>
              <p className="m-0">{p.notes.summary}</p>
              {p.notes.nextSteps.length > 0 && (
                <>
                  <b className="text-pw-ink">Next Steps</b>
                  {list(p.notes.nextSteps)}
                </>
              )}
            </>
          ) : facts.notes === "failed" ? (
            "The notes for this call could not be written."
          ) : (
            "The notes are being written from the recording."
          ),
      },
    past &&
      followUp && {
        id: "follow-up",
        icon: MessageSquareText,
        label: followUp.shared ? "Follow-Up Shared" : "Follow-Up Draft",
        body: (p) => (p.followUp?.sharedAt ? <>Shared <LocalTime iso={p.followUp.sharedAt} /></> : "The follow-up page is a draft. Open the call to finish and share it."),
      },
    past && !!followUp?.shared && { id: "opens", icon: Eye, count: followUp.opens, label: plural(followUp.opens, "Page Open"), body: (p) => (p.followUp?.opens.length ? times(p.followUp.opens) : "They haven't opened the page yet.") },
    past &&
      !!followUp?.accepted && {
        id: "accepted",
        icon: Trophy,
        label: "Accepted",
        tone: "good",
        body: (p) => p.followUp?.acceptedAt && <>Accepted {p.followUp.acceptedName && `by ${p.followUp.acceptedName}, `}<LocalTime iso={p.followUp.acceptedAt} /></>,
      },
    past && !!followUp?.email && { id: "email", icon: Mail, label: "Email Drafted", body: (p) => <>Subject: {p.followUp?.emailSubject}</> },
    facts.crm !== null && {
      id: "crm",
      icon: RefreshCw,
      label: facts.crm === "done" ? "In Your CRM" : facts.crm === "failed" ? "CRM Failed" : "Adding To CRM",
      tone: facts.crm === "done" ? "good" : facts.crm === "failed" ? "warn" : undefined,
      body: (p) => p.crmNote ?? (facts.crm === "done" ? "The contact and the report are in your CRM." : "The contact and the report are being added to your CRM."),
    },
  ];
  return items.filter((i): i is Item => !!i);
}

/** What decides a card's height, for working out how many fit. */
export const shapeOf = (call: CallRow, dense: boolean): CardShape => ({
  group: call.group,
  problems: call.facts.topProblems.length,
  about: !!call.facts.about,
  start: !!call.facts.start,
  next: !!call.facts.deal?.nextStep,
  items: itemsOf(call, dense).length,
  bot: !!call.bot,
});

/** How the call is set to be recorded, or null when its bot is missing, so picking the bot tries again. */
function recordedBy(bot: RowBot | null): RecordBy | null {
  if (!bot || bot.state === "none" || bot.state === "failed") return null;
  return bot.state === "computer" || bot.state === "off" ? bot.state : "bot";
}

function DealChip({ facts }: { facts: CallFacts }) {
  if (!facts.deal) return <Chip>No Outcome Yet</Chip>;
  const { stage, value } = facts.deal;
  const amount = value === null ? "" : ` · ${money(value)}`;
  return (
    <Chip tone={STAGE_TONES[stage]}>
      {stage === "open" ? "Open" : STAGE_NAMES[stage]}
      {amount}
    </Chip>
  );
}

/**
 * One call: its guest, when it is, what Prepwon has on it, and its bot. The card
 * is as tall as the fullest one in its row, with the counts and the bot at its
 * foot. Clicking the card opens the report; pointing at (or tapping) an item
 * shows the words behind it. A dense card keeps its problems behind their item.
 * A line added here needs its height in `cardUnits`.
 */
export function CallCard({
  call: c,
  dense,
  desktop,
  removing,
  onRemove,
  onRecordBy,
}: {
  call: CallRow;
  dense: boolean;
  /** The rep has the desktop app. */
  desktop: boolean;
  removing: boolean;
  onRemove: (notSales: boolean) => void;
  onRecordBy: (by: RecordBy) => void;
}) {
  const [peek, setPeek] = useState<CallPeek | "failed" | null>(null);
  const past = c.group === "past";
  const items = itemsOf(c, dense);
  const written = c.group === "upcoming" && !dense;
  const start = c.facts.start && (
    <>
      Start With <b className="text-pw-ink">{LEVER_NAMES[c.facts.start]}</b>
    </>
  );
  const asked = useRef(false);
  // Asked for once, when a rep first reaches the card, so a long list loads without every report's words.
  const load = async () => {
    if (asked.current) return;
    asked.current = true;
    try {
      const res = await fetch(`/api/calls/${encodeURIComponent(c.bookingId)}/peek`);
      if (!res.ok) throw new Error(String(res.status));
      setPeek((await res.json()) as CallPeek);
    } catch {
      asked.current = false;
      setPeek("failed");
    }
  };
  const who = [c.person, c.email !== c.name && c.email].filter(Boolean).join(" · ");
  const { deal } = c.facts;
  return (
    <li
      onPointerEnter={items.length ? load : undefined}
      onFocus={items.length ? load : undefined}
      aria-busy={removing}
      className={cn("relative flex min-w-0 flex-col gap-2 rounded-pw-14 border border-pw-line bg-pw-surface hover:border-pw-ink3", dense ? "p-3" : "p-4", removing && "opacity-50")}
    >
      <span className="flex items-center gap-2.5">
        <GuestAvatar bookingId={c.bookingId} name={c.person ?? c.name} />
        <Link
          href={`/app/report/${c.bookingId}`}
          className="line-clamp-2 min-w-0 flex-1 text-base leading-tight font-semibold break-words text-pw-ink no-underline after:absolute after:inset-0 after:rounded-pw-14"
        >
          {c.name}
        </Link>
        {c.owners.length > 0 && (
          <span className="flex shrink-0 -space-x-1.5">
            {c.owners.map((o) => (
              <OwnerIcon key={o.name} owner={o} />
            ))}
          </span>
        )}
        <CallMenu name={c.name} record={c.group === "upcoming" ? { current: recordedBy(c.bot), desktop, onChoose: onRecordBy } : null} disabled={removing} onRemove={onRemove} />
      </span>
      <span className="flex min-w-0 items-center justify-between gap-2">
        <Line icon={Clock}>{c.startsAt ? <LocalTime iso={c.startsAt} /> : "No Time Set"}</Line>
        {c.group === "upcoming" && c.startsAt && (
          <span className="shrink-0 text-xs whitespace-nowrap text-pw-ink3">
            <StartsIn iso={c.startsAt} />
          </span>
        )}
      </span>
      {who && <Line icon={User}>{who}</Line>}
      <span className="flex min-w-0 items-center gap-2">
        {c.facts.industry && (
          <Chip className="min-w-0">
            <span className="truncate">{c.facts.industry}</span>
          </Chip>
        )}
        <span className="flex shrink-0 gap-2">{past ? <DealChip facts={c.facts} /> : c.chips}</span>
        {c.platform && PLATFORM_LOGO[c.platform] && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={PLATFORM_LOGO[c.platform]} alt={c.platform} title={c.platform} className="relative z-10 ml-auto size-4 shrink-0" />
        )}
      </span>
      {written && c.facts.topProblems.length > 0 && (
        <div className="flex flex-col gap-1.5 text-sm">
          <span className="flex min-w-0 items-center justify-between gap-2">
            <b className="flex shrink-0 items-center gap-1.5 text-pw-ink">
              <TriangleAlert className="size-4 shrink-0 text-pw-accent" aria-hidden="true" />
              Likely Problems
            </b>
            {start && <span className="truncate text-xs text-pw-ink2">{start}</span>}
          </span>
          <ul className="m-0 flex list-disc flex-col gap-1 pl-5 text-pw-ink2 marker:text-pw-ink3">
            {c.facts.topProblems.map((p) => (
              <li key={p}>
                <span className="line-clamp-2">{p}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {written && c.facts.topProblems.length === 0 && (
        <>
          {c.facts.about && <p className="m-0 line-clamp-2 text-sm text-pw-ink2">{c.facts.about}</p>}
          {start && <Line icon={Target}>{start}</Line>}
        </>
      )}
      {past && deal?.nextStep && (
        <Line icon={Target}>
          Next Step:{" "}
          <b className="text-pw-ink">
            {deal.nextStep}
            {deal.nextAt && `, ${day(deal.nextAt)}`}
          </b>
        </Line>
      )}
      {(items.length > 0 || c.bot) && (
        <div className="mt-auto flex min-w-0 flex-col gap-2">
          {items.length > 0 && (
            <span className="grid grid-cols-2 gap-x-3 gap-y-1.5">
              {items.map((i) => (
                <Peek
                  key={i.id}
                  label={`${i.label}: ${c.name}`}
                  className="flex min-w-0 items-center gap-1.5 text-sm font-semibold whitespace-nowrap text-pw-ink2 hover:text-pw-ink"
                  trigger={
                    <>
                      <i.icon className={cn("size-4 shrink-0", i.tone === "good" ? "text-pw-good" : i.tone === "warn" ? "text-pw-warn" : "text-pw-accent")} aria-hidden="true" />
                      {i.count !== undefined && <b className="text-pw-ink">{i.count}</b>}
                      <span className="truncate">{i.label}</span>
                    </>
                  }
                >
                  <b className="text-pw-ink">{i.label}</b>
                  {peek === null ? "Loading" : peek === "failed" ? "This could not be loaded. Try again in a moment." : i.body(peek)}
                </Peek>
              ))}
            </span>
          )}
          {c.bot && <BotButton bookingId={c.bookingId} name={c.name} bot={c.bot} open={c.group === "upcoming"} />}
        </div>
      )}
    </li>
  );
}
