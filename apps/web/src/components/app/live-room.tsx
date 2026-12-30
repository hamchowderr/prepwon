"use client";

import { askingNow, CALL_STEPS, money, NOTHING_YET, stepLines } from "@prepwon/domain";
import { Calculator, Check, ChevronUp, Copy, ExternalLink, MessageSquareQuote, ScrollText, Wrench } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { CallFixes } from "@/components/app/call-fixes";
import { CallNumbers } from "@/components/app/call-numbers";
import { FitList } from "@/components/app/fit-list";
import { PlanWords } from "@/components/app/plan-words";
import { primaryAction, secondaryAction } from "@/components/app/parts";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useLiveStream } from "@/hooks/use-live-stream";
import { LEVER_NAMES } from "@/lib/levers";
import type { RepView } from "@/lib/live";
import { cn } from "@/lib/utils";

const label = "m-0 text-xs font-bold tracking-[0.08em] whitespace-nowrap uppercase";

type Said = { name: string; testid: string; body: React.ReactNode };

function Note({ name, testid, body }: Said) {
  return (
    <div className="border-t border-pw-line py-3 first:border-t-0 fit:py-4 fit-short:py-2" data-testid={testid}>
      <p className={cn(label, "whitespace-normal text-pw-ink2")}>{name}</p>
      <div className="mt-1 text-base leading-snug break-words text-pw-ink fit:text-xl fit-short:text-base">{body}</div>
    </div>
  );
}

/** Each tab's name, picture and colour, so a rep finds one without reading. */
const TABS = {
  said: { name: "What They Said", Icon: MessageSquareQuote, color: "text-sky-800! dark:text-sky-300! data-[state=active]:bg-sky-500/20!" },
  numbers: { name: "Numbers", Icon: Calculator, color: "text-amber-800! dark:text-amber-300! data-[state=active]:bg-amber-500/20!" },
  fixes: { name: "Fixes", Icon: Wrench, color: "text-emerald-800! dark:text-emerald-300! data-[state=active]:bg-emerald-500/20!" },
  transcript: { name: "Transcript", Icon: ScrollText, color: "text-violet-800! dark:text-violet-300! data-[state=active]:bg-violet-500/20!" },
} as const;
type Tab = keyof typeof TABS;
/** What helps at each step of the call, in the order of CALL_STEPS. */
const STEP_TAB: Tab[] = ["said", "numbers", "numbers", "fixes", "said"];
/** The notes that matter most at each step. The rest follow in the order they come up. */
const STEP_NOTES = [
  ["confirmed", "goal", "booked"],
  ["goal", "example", "booked"],
  ["example", "goal", "tried", "money-question"],
  ["tried", "money-question", "goal", "plan-sounds"],
  ["decider", "after-yes", "plan-sounds", "goal"],
];
/** As many notes as a rep can take in at a glance. */
const NOTES_SHOWN = 4;
const tabPanel = "flex min-h-0 flex-1 flex-col px-4 pb-3 data-[state=inactive]:hidden";

/**
 * The rep's screen during a call. A rep who is talking can read one thing, so the
 * next question (or, when the owner just pushed back, the question that finds out
 * what they mean) is the largest thing on it. Beside it one small panel shows what
 * helps at this step of the call; the rest is one press away in its tabs.
 * Updates arrive as the API server hears the call.
 */
export function LiveRoom({ callId, initial }: { callId: string; initial: RepView }) {
  const { value: v, status } = useLiveStream<RepView>(`/api/live/${callId}/stream`, initial);
  const [showing, setShowing] = useState<{ math?: boolean; better?: boolean }>({});
  const [showError, setShowError] = useState(false);
  const [copied, setCopied] = useState(false);
  const [picked, setPicked] = useState<{ tab: Tab; step: number } | null>(null);
  const [others, setOthers] = useState<string | null>(null);
  const shown = showing.math ?? v.showMath;
  const betterShown = !!v.better && (showing.better ?? v.showBetter ?? false);
  const sees = [betterShown && "The example", shown && (betterShown ? "the numbers they said" : "The numbers they said")].filter(Boolean).join(" and ");
  const now = askingNow(v);
  const question = now.lines[0]?.text ?? null;
  const othersShown = others !== null && others === question;
  const prospectFirst = v.prospect?.split(/\s+/)[0] ?? "The prospect";
  const gapRow = v.gap ? v.board.find((b) => b.lever === v.gap!.lever) : null;
  const before = stepLines(v.afterYes);
  const toHear = [...v.board, ...v.base].filter((n) => !n.said).length;
  const said: Said[] = [
    v.booked && { name: "What Made Them Book", testid: "booked", body: `“${v.booked.quote}”` },
    v.goal && {
      name: "Their Goal",
      testid: "goal",
      body: (
        <>
          {v.goal.amount ? <b>{money(v.goal.amount)} </b> : null}
          {v.goal.why}
          {v.urgency !== null && <span className="block text-pw-ink2">Urgency: {v.urgency} out of 10</span>}
        </>
      ),
    },
    v.moneyQuestion && { name: "They Asked What It's Worth", testid: "money-question", body: `“${v.moneyQuestion.text}”` },
    v.example && { name: "A Time It Happened", testid: "example", body: `“${v.example.quote}”` },
    v.tried && { name: "What They Tried Before", testid: "tried", body: `“${v.tried.quote}”` },
    (v.rating || v.missing) && { name: "How The Plan Sounds", testid: "plan-sounds", body: <PlanWords plan={v} /> },
    v.decider && {
      name: "Who Else Decides",
      testid: "decider",
      body: (
        <>
          {v.decider.role && <><b className="inline-block first-letter:uppercase">{v.decider.role}</b> </>}“{v.decider.quote}”
        </>
      ),
    },
    before.length > 0 && { name: "Before They Can Start", testid: "after-yes", body: before.join(", ") },
    !!v.confirmed?.length && {
      name: "Confirmed Before The Call · Your Notes",
      testid: "confirmed",
      body: (
        <dl className="m-0 grid gap-x-4 gap-y-1 sm:grid-cols-2">
          {v.confirmed.map((c) => (
            <div key={c.key} className="min-w-0">
              <dt className="font-bold">{c.name}</dt>
              <dd className="m-0 text-pw-ink2">{c.answer ?? "Confirmed"}</dd>
            </div>
          ))}
        </dl>
      ),
    },
  ].filter((n) => !!n);
  const first = STEP_NOTES[v.step] ?? [];
  const rank = (n: Said) => (first.includes(n.testid) ? first.indexOf(n.testid) : first.length);
  const notes = said.sort((a, b) => rank(a) - rank(b)).map((n) => <Note key={n.name} {...n} />);
  const counts: Record<Tab, number> = { said: notes.length, numbers: v.board.length, fixes: v.offers.length, transcript: v.transcript.length };
  // The panel follows the call. What the rep picks stays until the call moves on a step.
  const step = STEP_TAB[v.step] ?? "said";
  const tab = picked?.step === v.step ? picked.tab : counts[step] ? step : "numbers";
  const lines = v.transcript.map((line, i) => (
    <p key={`${line.at}-${i}`} className="m-0 py-1 text-[0.9375rem] leading-snug break-words text-pw-ink2">
      <b className="text-pw-ink">{line.rep ? "You" : line.speaker}</b> {line.text}
    </p>
  ));

  async function show(what: "math" | "better", next: boolean) {
    setShowing((s) => ({ ...s, [what]: next }));
    setShowError(false);
    const res = await fetch(`/api/live/${callId}/${what}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ show: next }),
    }).catch(() => null);
    if (!res?.ok) {
      setShowing((s) => ({ ...s, [what]: undefined }));
      setShowError(true);
    }
  }

  async function copyLink() {
    await navigator.clipboard?.writeText(v.screenUrl).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="flex min-h-svh flex-col fit:h-svh">
      <header className="flex flex-wrap items-center gap-x-5 gap-y-2 bg-[#1e2033] px-5 py-3 text-[#f2eee6]">
        <Link href="/app/live" className="text-sm text-[#c3c1d3] underline">
          ← Back To Live Calls
        </Link>
        <span className="flex items-center gap-2 text-sm" data-testid="stream-status">
          <span className={cn("size-2.5 rounded-full", status === "live" ? "bg-[#e5484d]" : "bg-[#c3c1d3]")} aria-hidden="true" />
          {status === "live" ? "Live" : "Reconnecting…"}
        </span>
        <span className="font-bold">{v.prospect ?? "Live Call"}</span>
        <ol className="m-0 flex list-none flex-wrap gap-1.5 p-0 lg:ml-auto" aria-label="Call steps">
          {CALL_STEPS.map((name, i) => (
            <li
              key={name}
              aria-current={i === v.step ? "step" : undefined}
              className={cn(
                "flex items-center gap-1 rounded-full px-3 py-1 text-sm whitespace-nowrap",
                i < v.step && "bg-white/10 text-[#f2eee6]",
                i === v.step && "bg-[#fdcc5c] font-bold text-[#1e2033]",
                i > v.step && "bg-white/5 text-[#c3c1d3]",
              )}
            >
              {i < v.step && <Check className="size-3.5" aria-label="done" />}
              <span>{name}</span>
            </li>
          ))}
        </ol>
        {v.talkTime && (
          <span className="text-xs text-[#c3c1d3]" data-testid="talk-time">
            You {v.talkTime.repPercent}% · {prospectFirst} {100 - v.talkTime.repPercent}%
          </span>
        )}
      </header>

      <main id="main" className="grid flex-1 gap-4 p-4 fit:min-h-0 fit:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] fit:grid-rows-[minmax(0,1fr)]">
        <div className="flex min-h-0 min-w-0 flex-col gap-4">
          {v.error && (
            <p role="status" className="m-0 rounded-pw-10 bg-pw-warn-bg px-4 py-2 text-sm text-pw-warn">
              {v.error}
            </p>
          )}
          <section className="flex flex-none flex-col justify-center rounded-pw-14 bg-[#3b426d] px-5 py-5 fit:px-10 text-[#fbf6ee] fit:grow fit-short:py-3" data-testid="ask-next">
            <p className={cn(label, "whitespace-normal text-[#fdcc5c]")}>{now.label}</p>
            {now.said && (
              <p className="m-0 mt-2 text-[0.9375rem] break-words text-[#e9e2f2]">
                {prospectFirst} said: “{now.said}”
              </p>
            )}
            {!now.lines.length ? (
              <>
                <h1 className="m-0 mt-2 font-serif text-[1.75rem] leading-tight font-medium">Waiting For The Call</h1>
                <p className="m-0 mt-3 text-[0.9375rem] text-[#e9e2f2]">{NOTHING_YET}</p>
              </>
            ) : now.lines[0]!.name === null ? (
              // A team's own answer is what someone said on a call, so it can be long.
              <h1 className={cn("m-0 mt-2 font-serif text-[1.75rem] leading-tight font-medium break-words", now.lines[0]!.text.length <= 160 ? "sm:text-[2rem] fit:text-[3.25rem] fit-short:text-[2.375rem]" : "fit:text-[2rem] fit-short:text-[1.75rem]")}>“{now.lines[0]!.text}”</h1>
            ) : (
              <>
                <h1 className="m-0 mt-2 text-[0.9375rem] font-normal text-[#e9e2f2]">Say these in your own words.</h1>
                <ol className="m-0 mt-3 flex list-none flex-col gap-4 p-0 fit-short:mt-2 fit-short:gap-2">
                  {now.lines.map((l) => (
                    <li key={l.name}>
                      <b className="text-sm text-[#f2b89a]">{l.name}</b>
                      <p className={"m-0 mt-0.5 font-serif text-xl leading-snug break-words fit:text-[1.75rem] fit-short:mt-0 fit-short:text-xl fit-short:leading-tight"}>“{l.text}”</p>
                    </li>
                  ))}
                </ol>
                {!now.then && <p className="m-0 mt-4 border-t border-white/20 pt-3 text-sm text-[#e9e2f2] fit-short:mt-2 fit-short:pt-2">{NOTHING_YET}</p>}
              </>
            )}
            {now.why && <p className="m-0 mt-3 text-[0.9375rem] text-[#e9e2f2]">{now.why}</p>}
            {now.or.length > 0 && (
              <div className="mt-4 text-sm text-[#e9e2f2] fit-short:mt-2">
                <button type="button" aria-expanded={othersShown} onClick={() => setOthers(othersShown ? null : question)} className="cursor-pointer border-0 bg-transparent p-0 font-bold text-[#f2b89a] underline underline-offset-2">
                  {othersShown ? "Hide Other Ways To Ask" : "Other Ways To Ask"}
                </button>
                {othersShown && now.or.map((q) => <p key={q} className="m-0 mt-2 text-lg leading-snug">“{q}”</p>)}
              </div>
            )}
            {now.then && (
              <p className="m-0 mt-4 border-t border-white/20 pt-3 text-sm break-words text-[#e9e2f2] fit-short:mt-2 fit-short:pt-2">
                <b className="text-[#f2b89a]">After that</b> “{now.then}”
              </p>
            )}
          </section>

          {v.gap && (
            <section className="grid flex-none grid-cols-[minmax(0,1fr)_auto] items-center gap-4 rounded-pw-14 border-2 border-pw-good bg-pw-good-bg px-4 py-2.5" data-testid="gap">
              <div>
                <p className={cn(label, "text-pw-good")}>Gap Found · {LEVER_NAMES[v.gap.lever]}</p>
                <p className="m-0 mt-1 text-[0.9375rem] text-pw-ink">{v.gap.evidence}</p>
              </div>
              {gapRow?.gain != null && gapRow.gain > 0 && (
                <p className="m-0 font-serif text-[2rem] font-medium text-pw-good">
                  {money(gapRow.gain)}
                  <span className="text-base">/yr</span>
                </p>
              )}
            </section>
          )}
        </div>

        <Tabs value={tab} onValueChange={(t) => setPicked({ tab: t as Tab, step: v.step })} className="min-h-0 min-w-0 gap-0 rounded-pw-14 border border-pw-line bg-pw-surface" data-testid="beside">
          <TabsList variant="line" className="scrollbar-hide h-auto! w-full flex-none justify-start gap-0 overflow-x-auto sm:gap-1 border-b border-pw-line px-2 py-1.5" aria-label="About This Call">
            {(Object.entries(TABS) as [Tab, (typeof TABS)[Tab]][]).map(([t, { name, Icon, color }]) => (
              <TabsTrigger key={t} value={t} className={cn("flex-auto flex-col gap-1 rounded-pw-8 px-1 py-1.5 text-xs font-bold transition-none after:hidden sm:flex-row sm:gap-1.5 sm:px-1.5 sm:text-[0.8125rem] xl:text-sm", color)}>
                <Icon className="size-4" aria-hidden="true" />
                {name}
                {(t === "said" || t === "fixes") && counts[t] > 0 && <span className="hidden font-normal sm:inline">{counts[t]}</span>}
              </TabsTrigger>
            ))}
          </TabsList>
          <TabsContent value="said" forceMount className={tabPanel}>
            <FitList title="What They Said" more={`All ${notes.length} Notes`} max={NOTES_SHOWN}>
              {notes.length ? notes : <p className="m-0 py-3 text-base text-pw-ink2">Their goal and what they say about the problem show here.</p>}
            </FitList>
          </TabsContent>
          <TabsContent value="numbers" forceMount className={tabPanel}>
            <CallNumbers view={v} toHear={toHear} />
          </TabsContent>
          <TabsContent value="fixes" forceMount className={tabPanel}>
            <CallFixes view={v} />
          </TabsContent>
          <TabsContent value="transcript" forceMount className={tabPanel}>
            <FitList title="Transcript" more="More Of The Transcript" newest aria-label="Transcript" role="region" className="flex-1" listClassName="max-h-96 fit:max-h-none fit:flex-1">
              {lines.length ? lines : <p className="m-0 py-3 text-base text-pw-ink2">No one has spoken yet.</p>}
            </FitList>
          </TabsContent>
        </Tabs>
      </main>

      <footer className="flex flex-none flex-wrap items-center gap-3 border-t border-pw-line bg-pw-surface px-5 py-2.5 sm:sticky sm:bottom-0">
        <p className="m-0 text-sm text-pw-ink2" data-testid="prospect-sees">
          {prospectFirst} sees:{" "}
          <b className="text-pw-ink">{sees || "Nothing yet"}</b>
          {showError && <span className="text-pw-warn"> · That didn&apos;t save. Try again.</span>}
        </p>
        <span className="grid w-full gap-2 sm:ml-auto sm:flex sm:w-auto sm:flex-wrap">
          <DropdownMenu>
            <DropdownMenuTrigger className={secondaryAction}>
              <span>{copied ? "Link Copied" : "Their Screen"}</span>
              <ChevronUp className="size-4" aria-hidden="true" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={copyLink}>
                <Copy aria-hidden="true" />
                Copy Prospect Link
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <a href={v.screenUrl} target="_blank" rel="noreferrer">
                  <ExternalLink aria-hidden="true" />
                  Preview Their Screen
                </a>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          {v.better && (
            <button type="button" onClick={() => show("better", !betterShown)} aria-pressed={betterShown} title={v.better.service} className={secondaryAction}>
              {betterShown ? "Hide The Example" : "Show Them The Example"}
            </button>
          )}
          <button type="button" onClick={() => show("math", !shown)} aria-pressed={shown} className={primaryAction}>
            {shown ? "Hide The Numbers" : "Show Them The Numbers"}
          </button>
        </span>
      </footer>
    </div>
  );
}
