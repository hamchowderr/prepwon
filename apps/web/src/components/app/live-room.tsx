"use client";

import { CALL_STEPS, fmt, money, amountsText, payoffText, stepLines } from "@prepwon/domain";
import { Check, Copy, ExternalLink } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { CallFunnel, SystemChecks } from "@/components/app/call-funnel";
import { ManualWork } from "@/components/app/manual-work";
import { NumberIcon } from "@/components/app/number-icon";
import { PlanWords } from "@/components/app/plan-words";
import { Chip, primaryAction, secondaryAction } from "@/components/app/parts";
import { useLiveStream } from "@/hooks/use-live-stream";
import { capacityName, LEVER_NAMES, NUMBER_NAMES } from "@/lib/levers";
import type { RepView } from "@/lib/live";
import { cn } from "@/lib/utils";

const label = "m-0 text-xs font-bold tracking-[0.08em] whitespace-nowrap uppercase";

const FIT: Record<RepView["offers"][number]["fit"], { text: string; tone: "good" | "live" | "plain" }> = {
  strong: { text: "Fits The Gap", tone: "good" },
  possible: { text: "Possible", tone: "live" },
  ask: { text: "Ask First", tone: "plain" },
};

/**
 * The rep's screen during a call: the next question first (or, when the owner
 * just pushed back, the question that finds out what they mean), then the five
 * numbers as the prospect says them, the fixes they point to, and the transcript.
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
  // Something the owner just said, or time running out, comes before the opening.
  const opening = v.pushback || v.askNow ? null : (v.recap ?? v.opening);
  const prospectFirst = v.prospect?.split(/\s+/)[0] ?? "The prospect";
  // It sits beside the fixes from the moment one is picked, so nobody offers the same thing again.
  const picking = v.step >= CALL_STEPS.indexOf("Pick The Fix");
  const tried = v.tried && (
    <div className="rounded-pw-14 border border-pw-line bg-pw-surface p-4 sm:only:col-span-2" data-testid="tried">
      <p className={cn(label, "text-pw-ink2")}>What They Tried Before</p>
      <p className="m-0 mt-1 text-[0.9375rem] break-words text-pw-ink">“{v.tried.quote}”</p>
    </div>
  );
  const gapRow = v.gap ? v.board.find((b) => b.lever === v.gap!.lever) : null;
  const before = stepLines(v.afterYes);
  const toHear = [...v.board.map((b) => ({ key: b.lever, value: b.value, said: b.said })), ...v.base].filter((n) => !n.said);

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
    <div className="flex min-h-svh flex-col">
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

      <main id="main" className="grid flex-1 gap-5 p-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <div className="flex min-w-0 flex-col gap-4">
          {v.error && (
            <p role="status" className="m-0 rounded-pw-10 bg-pw-warn-bg px-4 py-2 text-sm text-pw-warn">
              {v.error}
            </p>
          )}
          <section className="rounded-pw-14 bg-[#3b426d] p-6 text-[#fbf6ee]" data-testid="ask-next">
            <p className={cn(label, "whitespace-normal text-[#fdcc5c]")}>{v.pushback ? `They Pushed Back · ${v.pushback.name}` : v.askNow ? `Ask Next · ${v.askNow.name}` : opening ? (v.recap ? "Go Over The Last Call" : "Open The Call") : "Ask Next"}</p>
            {v.pushback || v.askNow ? (
              <>
                {v.pushback && (
                  <p className="m-0 mt-2 text-[0.9375rem] break-words text-[#e9e2f2]">
                    {prospectFirst} said: “{v.pushback.quote}”
                  </p>
                )}
                {/* A team's own answer is what someone said on a call, so it can be long. */}
                <h1 className={cn("m-0 mt-2 font-serif text-[1.75rem] leading-tight font-medium break-words", (v.pushback ?? v.askNow!).ask.length <= 160 && "sm:text-[2.125rem]")}>“{(v.pushback ?? v.askNow!).ask}”</h1>
                {v.pushback?.team && <p className="m-0 mt-3 text-[0.9375rem] text-[#e9e2f2]">Your team&apos;s answer</p>}
                {!v.pushback && <p className="m-0 mt-3 text-[0.9375rem] text-[#e9e2f2]">{v.askNow!.why}</p>}
                {v.askNext && (
                  <p className="m-0 mt-4 border-t border-white/20 pt-3 text-sm break-words text-[#e9e2f2]">
                    <b className="text-[#f2b89a]">After that</b> “{v.askNext.question}”
                  </p>
                )}
              </>
            ) : opening ? (
              <>
                <h1 className="m-0 mt-2 text-[0.9375rem] font-normal text-[#e9e2f2]">Say these in your own words.</h1>
                <ol className="m-0 mt-3 flex list-none flex-col gap-4 p-0">
                  {opening.map((l) => (
                    <li key={l.name}>
                      <b className="text-sm text-[#f2b89a]">{l.name}</b>
                      <p className="m-0 mt-0.5 font-serif text-xl leading-snug break-words">“{l.line}”</p>
                    </li>
                  ))}
                </ol>
                <p className="m-0 mt-4 border-t border-white/20 pt-3 text-sm break-words text-[#e9e2f2]">
                  {v.askNext ? (
                    <>
                      <b className="text-[#f2b89a]">After that</b> “{v.askNext.question}”
                    </>
                  ) : (
                    "The next question shows here once the meeting bot hears the conversation."
                  )}
                </p>
              </>
            ) : v.askNext ? (
              <>
                <h1 className="m-0 mt-2 font-serif text-[1.75rem] leading-tight font-medium break-words sm:text-[2.125rem]">
                  “{v.askNext.question}”
                </h1>
                <p className="m-0 mt-3 text-[0.9375rem] text-[#e9e2f2]">{v.askNext.reason}</p>
                {v.askNext.alternates.length > 0 && (
                  <div className="mt-4 border-t border-white/20 pt-3 text-sm text-[#e9e2f2]">
                    {v.askNext.alternates.map((q) => (
                      <p key={q} className="m-0 mt-1 first:mt-0">
                        <b className="text-[#f2b89a]">or</b> “{q}”
                      </p>
                    ))}
                  </div>
                )}
              </>
            ) : (
              <>
                <h1 className="m-0 mt-2 font-serif text-[1.75rem] leading-tight font-medium">Waiting For The Call</h1>
                <p className="m-0 mt-3 text-[0.9375rem] text-[#e9e2f2]">
                  The next question shows here once the meeting bot hears the conversation.
                </p>
              </>
            )}
          </section>

          {v.gap && (
            <section className="flex flex-wrap items-center justify-between gap-4 rounded-pw-14 border-2 border-pw-good bg-pw-good-bg p-5" data-testid="gap">
              <div className="max-w-[26rem]">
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

          {v.funnel && <CallFunnel funnel={v.funnel} />}
          {v.work && <ManualWork work={v.work} />}

          {v.checks.length > 0 && <SystemChecks checks={v.checks} />}

          {(v.booked || v.goal || v.moneyQuestion || v.example || (tried && !picking) || v.decider || v.rating || v.missing || before.length > 0) && (
            <section className="grid gap-3 sm:grid-cols-2 sm:[&>:last-child:nth-child(odd)]:col-span-2">
              {v.booked && (
                <div className="rounded-pw-14 border border-pw-line bg-pw-surface p-4" data-testid="booked">
                  <p className={cn(label, "text-pw-ink2")}>What Made Them Book</p>
                  <p className="m-0 mt-1 text-[0.9375rem] break-words text-pw-ink">“{v.booked.quote}”</p>
                </div>
              )}
              {v.goal && (
                <div className="rounded-pw-14 border border-pw-line bg-pw-surface p-4">
                  <p className={cn(label, "text-pw-ink2")}>Their Goal</p>
                  <p className="m-0 mt-1 text-[0.9375rem] text-pw-ink">
                    {v.goal.amount ? <b>{money(v.goal.amount)} </b> : null}
                    {v.goal.why}
                  </p>
                  {v.urgency !== null && <p className="m-0 mt-1 text-sm text-pw-ink2">Urgency: {v.urgency} out of 10</p>}
                </div>
              )}
              {v.moneyQuestion && (
                <div className="rounded-pw-14 border border-pw-line bg-pw-surface p-4">
                  <p className={cn(label, "text-pw-ink2")}>They Asked What It&apos;s Worth</p>
                  <p className="m-0 mt-1 text-[0.9375rem] text-pw-ink">“{v.moneyQuestion.text}”</p>
                </div>
              )}
              {v.example && (
                <div className="rounded-pw-14 border border-pw-line bg-pw-surface p-4" data-testid="example">
                  <p className={cn(label, "text-pw-ink2")}>A Time It Happened</p>
                  <p className="m-0 mt-1 text-[0.9375rem] break-words text-pw-ink">“{v.example.quote}”</p>
                </div>
              )}
              {!picking && tried}
              {(v.rating || v.missing) && (
                <div className="rounded-pw-14 border border-pw-line bg-pw-surface p-4" data-testid="plan-sounds">
                  <p className={cn(label, "text-pw-ink2")}>How The Plan Sounds</p>
                  <PlanWords plan={v} className="mt-1 text-[0.9375rem] text-pw-ink" />
                </div>
              )}
              {v.decider && (
                <div className="rounded-pw-14 border border-pw-line bg-pw-surface p-4" data-testid="decider">
                  <p className={cn(label, "text-pw-ink2")}>Who Else Decides</p>
                  <p className="m-0 mt-1 text-[0.9375rem] break-words text-pw-ink">
                    {v.decider.role && <><b className="inline-block first-letter:uppercase">{v.decider.role}</b> </>}“{v.decider.quote}”
                  </p>
                </div>
              )}
              {before.length > 0 && (
                <div className="rounded-pw-14 border border-pw-line bg-pw-surface p-4" data-testid="after-yes">
                  <p className={cn(label, "text-pw-ink2")}>Before They Can Start</p>
                  <p className="m-0 mt-1 text-[0.9375rem] break-words text-pw-ink">{before.join(", ")}</p>
                </div>
              )}
            </section>
          )}

          {!!v.confirmed?.length && (
            <section className="rounded-pw-14 border border-pw-line bg-pw-surface p-4" data-testid="confirmed">
              <p className={cn(label, "whitespace-normal text-pw-ink2")}>Confirmed Before The Call · Your Notes</p>
              <dl className="m-0 mt-2 grid gap-x-6 gap-y-2 text-[0.9375rem] sm:grid-cols-2">
                {v.confirmed.map((c) => (
                  <div key={c.key} className="min-w-0">
                    <dt className="text-sm font-bold text-pw-ink">{c.name}</dt>
                    <dd className="m-0 break-words text-pw-ink2">{c.answer ?? "Confirmed"}</dd>
                  </div>
                ))}
              </dl>
            </section>
          )}

          {toHear.length > 0 && (
            <section>
              <p className={cn(label, "mb-2 text-pw-ink2")}>Still To Hear · {toHear.length} Left</p>
              <div className="flex flex-wrap gap-2 text-sm">
                {toHear.map((b) => (
                  <span key={b.key} className="rounded-pw-8 border border-dashed border-pw-ink3 px-2.5 py-1 text-pw-ink2">
                    {NUMBER_NAMES[b.key]}
                    {b.value != null ? ` · Est ${fmt(b.key, b.value)}` : ""}
                  </span>
                ))}
              </div>
            </section>
          )}
        </div>

        <div className="flex min-w-0 flex-col gap-4">
          <section>
            <div className="mb-2 flex flex-wrap justify-between gap-2 text-pw-ink2">
              <h2 className={label}>Their Five Numbers</h2>
              <span className={label}>Said · Est = Industry Usual</span>
            </div>
            <ul className="m-0 list-none overflow-hidden rounded-pw-14 border border-pw-line bg-pw-surface p-0" data-testid="board">
              {v.board.map((b) => (
                <li
                  key={b.lever}
                  data-lever={b.lever}
                  className={cn(
                    "grid grid-cols-[auto_minmax(0,1fr)_auto_auto] items-center gap-3 border-t border-pw-line px-4 py-3 first:border-t-0",
                    b.weakest && "bg-pw-hl",
                  )}
                >
                  <NumberIcon of={b.lever} />
                  <span className="font-bold text-pw-ink">{LEVER_NAMES[b.lever]}</span>
                  <span className="font-serif text-xl text-pw-ink tabular-nums" data-testid="board-value">
                    {b.value != null ? fmt(b.lever, b.value) : "?"}
                  </span>
                  <span className="flex min-w-12 sm:min-w-[5.5rem] items-center justify-end gap-2">
                    <Chip tone={b.said ? "accent" : "plain"}>{b.said ? "Said" : b.value != null ? "Est" : "Ask"}</Chip>
                  </span>
                </li>
              ))}
            </ul>
          </section>

          {(v.base.length > 0 || v.pastCustomers) && (
            <section>
              <h2 className={cn(label, "mb-2 text-pw-ink2")}>Customers They Already Have</h2>
              <ul className="m-0 list-none overflow-hidden rounded-pw-14 border border-pw-line bg-pw-surface p-0" data-testid="base">
                {v.base.map((b) => (
                  <li key={b.key} className="grid grid-cols-[auto_minmax(0,1fr)_auto_auto] items-center gap-3 border-t border-pw-line px-4 py-3 first:border-t-0">
                    <NumberIcon of={b.key} />
                    <span className="font-bold text-pw-ink">{NUMBER_NAMES[b.key]}</span>
                    <span className="font-serif text-xl text-pw-ink tabular-nums">{b.value != null ? fmt(b.key, b.value) : "?"}</span>
                    <span className="flex min-w-12 sm:min-w-[5.5rem] items-center justify-end">
                      <Chip tone={b.said ? "accent" : "plain"}>{b.said ? "Said" : b.value != null ? "Est" : "Ask"}</Chip>
                    </span>
                  </li>
                ))}
                {v.pastCustomers && (
                  <li className="grid grid-cols-[auto_minmax(0,1fr)_auto_auto] items-center gap-x-3 border-t border-pw-line px-4 py-3 first:border-t-0">
                    <span className="row-span-2 row-start-1 flex">
                      <NumberIcon of="past" />
                    </span>
                    <span className="col-start-2 row-start-1 font-bold text-pw-ink">Past Customers</span>
                    <span className="col-span-3 col-start-2 row-start-2 text-sm text-pw-ink2">
                      {v.pastCustomers.years} {v.pastCustomers.years === 1 ? "year" : "years"} in business × {v.pastCustomers.said ? "the customers a year they said" : "the usual customers a year"}
                    </span>
                    <span className="row-start-1 font-serif text-xl text-pw-ink tabular-nums">
                      {v.pastCustomers.low.toLocaleString("en-US")} to {v.pastCustomers.high.toLocaleString("en-US")}
                    </span>
                    <span className="row-start-1 flex min-w-12 sm:min-w-[5.5rem] items-center justify-end">
                      <Chip>Est</Chip>
                    </span>
                  </li>
                )}
              </ul>
            </section>
          )}

          {v.capacity && (
            <section>
              <h2 className={cn(label, "mb-2 text-pw-ink2")}>Room For More Work</h2>
              <ul className="m-0 list-none overflow-hidden rounded-pw-14 border border-pw-line bg-pw-surface p-0" data-testid="capacity">
                {v.capacity.rows.map((r) => (
                  <li key={r.key} className="grid grid-cols-[auto_minmax(0,1fr)_auto_auto] items-center gap-3 border-t border-pw-line px-4 py-3 first:border-t-0">
                    <NumberIcon of={r.key} />
                    <span className="font-bold text-pw-ink">{capacityName(r.key, v.capacity!.unit)}</span>
                    <span className="font-serif text-xl text-pw-ink tabular-nums">{r.value === null ? "?" : r.key === "worth" ? money(r.value) : r.value.toLocaleString("en-US")}</span>
                    <span className="flex min-w-12 sm:min-w-[5.5rem] items-center justify-end">
                      <Chip tone={r.value === null ? "plain" : "accent"}>{r.value === null ? "Ask" : "Said"}</Chip>
                    </span>
                  </li>
                ))}
              </ul>
              {v.capacity.sums?.monthly ? (
                <p className="mt-2 mb-0 text-sm text-pw-ink2">The empty ones would bring in about {money(v.capacity.sums.monthly)} a month, before costs.</p>
              ) : null}
            </section>
          )}

          <section>
            <div className="mb-2 flex flex-wrap justify-between gap-2 text-pw-ink2">
              <h2 className={label}>Fixes To Weigh</h2>
              <span className={label}>From Your Playbook</span>
            </div>
            {picking && tried && <div className="mb-2">{tried}</div>}
            {v.offers.length === 0 ? (
              <p className="m-0 rounded-pw-14 border border-pw-line bg-pw-surface p-4 text-sm text-pw-ink2">
                Fixes show once there are numbers to weigh them on. Add prices to your services to see what each is worth.
              </p>
            ) : (
              <ol className="m-0 flex list-none flex-col gap-2 p-0" data-testid="offers">
                {v.offers.map((o, i) => (
                  <li
                    key={o.offer.id}
                    className={cn(
                      "grid grid-cols-[1.5rem_minmax(0,1fr)_auto] items-center gap-3 rounded-pw-14 border border-pw-line bg-pw-surface px-4 py-3",
                      i === 0 && o.fit === "strong" && "border-2 border-pw-good shadow-[0_0_0_4px_var(--pw-good-bg)]",
                    )}
                  >
                    <span className="font-serif text-2xl text-pw-ink">{i + 1}</span>
                    <span className="min-w-0 leading-tight">
                      <b className="block break-words text-pw-ink">{o.offer.name}</b>
                      <span className="text-sm text-pw-ink2">
                        {LEVER_NAMES[o.offer.lever]} · {amountsText(o.offer, "No Price Set")}
                        {o.paybackDays != null ? ` · Pays back in ${o.paybackDays} days` : ""}
                      </span>
                      {o.fromWork && <span className="block text-sm text-pw-ink2">What the work by hand costs them today</span>}
                      {o.payoff && (
                        <span className="mt-1 block text-sm text-pw-ink2" data-testid="payoff">
                          <b className="text-pw-ink">{payoffText(o.payoff).needed}</b> {payoffText(o.payoff).lost}
                        </span>
                      )}
                      {o.ask && <span className="block text-sm text-pw-ink2">Ask: {o.ask}</span>}
                    </span>
                    <span className="flex flex-col items-end gap-1">
                      <span className="font-serif text-xl whitespace-nowrap text-pw-good">
                        {o.value > 0 ? `${money(o.value)}/yr` : "—"}
                      </span>
                      <Chip tone={FIT[o.fit].tone}>{FIT[o.fit].text}</Chip>
                    </span>
                  </li>
                ))}
              </ol>
            )}
            {v.offers.some((o) => o.estimated) && (
              <p className="m-0 mt-2 text-sm text-pw-ink2">Figures use industry usual numbers until theirs are said.</p>
            )}
          </section>

          <section aria-label="Transcript" className="rounded-pw-14 border border-pw-line bg-pw-surface p-4 text-[0.9375rem]">
            {v.transcript.length === 0 ? (
              <p className="m-0 text-pw-ink2">No one has spoken yet.</p>
            ) : (
              v.transcript.map((line, i) => (
                <p key={`${line.at}-${i}`} className="m-0 py-0.5 break-words text-pw-ink2">
                  <b className="text-pw-ink">{line.rep ? "You" : line.speaker}</b> {line.text}
                </p>
              ))
            )}
          </section>
        </div>
      </main>

      <footer className="flex flex-wrap items-center gap-3 border-t border-pw-line bg-pw-surface px-5 py-3">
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
