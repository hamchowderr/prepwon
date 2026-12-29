"use client";

import { askingNow, CALL_STEPS, money, NOTHING_YET, stepLines } from "@prepwon/domain";
import { Check, Copy, ExternalLink } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { CallFixes } from "@/components/app/call-fixes";
import { CallNumbers } from "@/components/app/call-numbers";
import { FitList } from "@/components/app/fit-list";
import { PlanWords } from "@/components/app/plan-words";
import { primaryAction, secondaryAction } from "@/components/app/parts";
import { useLiveStream } from "@/hooks/use-live-stream";
import { LEVER_NAMES } from "@/lib/levers";
import type { RepView } from "@/lib/live";
import { cn } from "@/lib/utils";

const label = "m-0 text-xs font-bold tracking-[0.08em] whitespace-nowrap uppercase";

function Note({ name, testid, body, wide = false }: { name: string; testid?: string; body: React.ReactNode; wide?: boolean }) {
  return (
    <div className={cn("rounded-pw-10 border border-pw-line bg-pw-surface px-3 py-1.5", wide && "sm:col-span-2")} data-testid={testid}>
      <p className={cn(label, "whitespace-normal text-pw-ink2")}>{name}</p>
      <div className="mt-0.5 text-sm leading-snug break-words text-pw-ink">{body}</div>
    </div>
  );
}

/**
 * The rep's screen during a call: the next question first (or, when the owner
 * just pushed back, the question that finds out what they mean), then what the
 * prospect said, their numbers and the fixes they point to. On a laptop it all
 * fits the window; what has no room opens in a side panel.
 * Updates arrive as the API server hears the call.
 */
export function LiveRoom({ callId, initial }: { callId: string; initial: RepView }) {
  const { value: v, status } = useLiveStream<RepView>(`/api/live/${callId}/stream`, initial);
  const [showing, setShowing] = useState<{ math?: boolean; better?: boolean }>({});
  const [showError, setShowError] = useState(false);
  const [copied, setCopied] = useState(false);
  const shown = showing.math ?? v.showMath;
  const betterShown = !!v.better && (showing.better ?? v.showBetter ?? false);
  const sees = [betterShown && "The example", shown && (betterShown ? "the numbers they said" : "The numbers they said")].filter(Boolean).join(" and ");
  const now = askingNow(v);
  const prospectFirst = v.prospect?.split(/\s+/)[0] ?? "The prospect";
  // It sits beside the fixes from the moment one is picked, so nobody offers the same thing again.
  const picking = v.step >= CALL_STEPS.indexOf("Pick The Fix");
  const tried = v.tried && <Note name="What They Tried Before" testid="tried" body={`“${v.tried.quote}”`} />;
  const gapRow = v.gap ? v.board.find((b) => b.lever === v.gap!.lever) : null;
  const before = stepLines(v.afterYes);
  const toHear = [...v.board, ...v.base].filter((n) => !n.said).length;
  /** What they said beside the numbers. */
  const heard = [
    v.booked && { name: "What Made Them Book", testid: "booked", body: `“${v.booked.quote}”` },
    v.goal && {
      name: "Their Goal",
      body: (
        <>
          {v.goal.amount ? <b>{money(v.goal.amount)} </b> : null}
          {v.goal.why}
          {v.urgency !== null && <span className="block text-pw-ink2">Urgency: {v.urgency} out of 10</span>}
        </>
      ),
    },
    v.moneyQuestion && { name: "They Asked What It's Worth", body: `“${v.moneyQuestion.text}”` },
    v.example && { name: "A Time It Happened", testid: "example", body: `“${v.example.quote}”` },
    !picking && v.tried && { name: "What They Tried Before", testid: "tried", body: `“${v.tried.quote}”` },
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
  ].filter((n) => !!n);
  // While there is little beside it, the question has the room to be read from further away.
  const large = !v.gap && heard.length < 3;
  const notes = [
    // Two to a row; an odd last one takes its whole row.
    ...heard.map((n, i) => <Note key={n.name} {...n} wide={i === heard.length - 1 && i % 2 === 0} />),
    !!v.confirmed?.length && (
      <Note
        key="confirmed"
        name="Confirmed Before The Call · Your Notes"
        testid="confirmed"
        wide
        body={
          <dl className="m-0 grid gap-x-4 gap-y-1 sm:grid-cols-2">
            {v.confirmed.map((c) => (
              <div key={c.key} className="min-w-0">
                <dt className="font-bold">{c.name}</dt>
                <dd className="m-0 text-pw-ink2">{c.answer ?? "Confirmed"}</dd>
              </div>
            ))}
          </dl>
        }
      />
    ),
  ].filter((n) => !!n);
  const lines = v.transcript.map((line, i) => (
    <p key={`${line.at}-${i}`} className="m-0 py-0.5 text-sm leading-snug break-words text-pw-ink2">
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

      <main id="main" className="grid flex-1 gap-4 p-4 fit:min-h-0 fit:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1.05fr)] fit:grid-rows-[minmax(0,1fr)]">
        {/* The gap keeps its size, what they said takes what it needs, and the question takes the rest. */}
        <div className="scrollbar-hide flex min-h-0 min-w-0 flex-col gap-3 fit:overflow-y-auto">
          {v.error && (
            <p role="status" className="m-0 rounded-pw-10 bg-pw-warn-bg px-4 py-2 text-sm text-pw-warn">
              {v.error}
            </p>
          )}
          <section className="flex flex-none flex-col justify-center rounded-pw-14 bg-[#3b426d] px-5 py-4 text-[#fbf6ee] fit:grow fit-short:py-3" data-testid="ask-next">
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
              <h1 className={cn("m-0 mt-2 font-serif text-[1.75rem] leading-tight font-medium break-words", now.lines[0]!.text.length <= 160 && ["sm:text-[2rem]", large && "fit:text-[2.75rem]"], "fit-short:text-[1.5rem]")}>“{now.lines[0]!.text}”</h1>
            ) : (
              <>
                <h1 className="m-0 mt-2 text-[0.9375rem] font-normal text-[#e9e2f2]">Say these in your own words.</h1>
                <ol className="m-0 mt-3 flex list-none flex-col gap-4 p-0 fit-short:mt-2 fit-short:gap-2">
                  {now.lines.map((l) => (
                    <li key={l.name}>
                      <b className="text-sm text-[#f2b89a]">{l.name}</b>
                      <p className={cn("m-0 mt-0.5 font-serif text-xl leading-snug break-words", large && "fit:text-[1.625rem]", "fit-short:mt-0 fit-short:text-base fit-short:leading-tight")}>“{l.text}”</p>
                    </li>
                  ))}
                </ol>
                {!now.then && <p className="m-0 mt-4 border-t border-white/20 pt-3 text-sm text-[#e9e2f2] fit-short:mt-2 fit-short:pt-2">{NOTHING_YET}</p>}
              </>
            )}
            {now.why && <p className="m-0 mt-3 text-[0.9375rem] text-[#e9e2f2]">{now.why}</p>}
            {now.or.length > 0 && (
              <div className="mt-4 border-t border-white/20 pt-3 text-sm text-[#e9e2f2] fit-short:mt-2 fit-short:pt-2">
                {now.or.map((q) => (
                  <p key={q} className="m-0 mt-1 first:mt-0">
                    <b className="text-[#f2b89a]">or</b> “{q}”
                  </p>
                ))}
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

          {notes.length > 0 && (
            <FitList heading={<h2 className={label}>What They Said</h2>} title="What They Said" more={`All ${notes.length} Notes`} className="min-h-6" listClassName="grid gap-2 sm:grid-cols-2">
              {notes}
            </FitList>
          )}
        </div>

        <CallNumbers view={v} toHear={toHear} />
        {/* The transcript takes what the fixes leave: the whole column before there are any. */}
        <div className="flex min-h-0 min-w-0 flex-col gap-3">
          <CallFixes view={v} tried={picking && tried} />
          <FitList
            heading={<h2 className={label}>Transcript</h2>}
            title="Transcript"
            more="More Of The Transcript"
            newest
            aria-label="Transcript"
            role="region"
            className="fit:min-h-32 fit:flex-1"
            listClassName="max-h-56 rounded-pw-10 border border-pw-line bg-pw-surface px-3 py-1.5 fit:max-h-none fit:flex-1"
          >
            {lines.length ? lines : <p className="m-0 py-0.5 text-sm text-pw-ink2">No one has spoken yet.</p>}
          </FitList>
        </div>
      </main>

      <footer className="flex flex-none flex-wrap items-center gap-3 border-t border-pw-line bg-pw-surface px-5 py-2.5 sm:sticky sm:bottom-0">
        <p className="m-0 text-sm text-pw-ink2" data-testid="prospect-sees">
          {prospectFirst} sees:{" "}
          <b className="text-pw-ink">{sees || "Nothing yet"}</b>
          {showError && <span className="text-pw-warn"> · That didn&apos;t save. Try again.</span>}
        </p>
        <span className="grid w-full gap-2 sm:ml-auto sm:flex sm:w-auto sm:flex-wrap">
          <button type="button" onClick={copyLink} className={secondaryAction}>
            <Copy className="size-4" aria-hidden="true" />
            <span>{copied ? "Copied" : "Copy Prospect Link"}</span>
          </button>
          <a href={v.screenUrl} target="_blank" rel="noreferrer" className={secondaryAction}>
            <ExternalLink className="size-4" aria-hidden="true" />
            <span>Preview Their Screen</span>
          </a>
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
