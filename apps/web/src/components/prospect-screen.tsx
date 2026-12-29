"use client";

import { fmt, money, NUMBER_KEYS } from "@prepwon/domain";
import { BetterVersion } from "@/components/better-version";
import { useLiveStream } from "@/hooks/use-live-stream";
import { FUNNEL_NAMES, funnelText, LEVER_NAMES, NUMBER_NAMES, WORK_NAMES, workText } from "@/lib/levers";
import type { ProspectView } from "@/lib/live";

const label = "m-0 text-xs font-bold tracking-[0.08em] whitespace-nowrap uppercase";

const EMPTY: ProspectView = { prospect: null, showMath: false, said: {}, funnel: [], work: null, goal: null, gap: null, better: null };

/**
 * What the prospect sees on a shared link during the call: only the numbers
 * they said, their goal and the gap, and an example of the service that fits,
 * each only while the rep shows it.
 * The API server strips everything else before it reaches this page.
 */
export function ProspectScreen({ stream, initial }: { stream: string; initial: ProspectView | null }) {
  const { value: v, status } = useLiveStream<ProspectView>(stream, initial ?? EMPTY);
  const said = [
    ...v.funnel.map((f) => ({ key: f.key as string, name: FUNNEL_NAMES[f.key], value: funnelText(f), quote: f.quote })),
    ...NUMBER_KEYS.flatMap((l) => (v.said[l] ? [{ key: l as string, name: NUMBER_NAMES[l], value: fmt(l, v.said[l].value), quote: v.said[l].quote }] : [])),
    ...(v.work?.parts.map((p) => ({ key: p.key as string, name: WORK_NAMES[p.key], value: workText(p), quote: p.quote })) ?? []),
  ];
  return (
    <div className="pw-app flex min-h-svh flex-col">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-pw-line px-5 py-4">
        <span className="font-serif text-xl text-pw-ink">prepwon</span>
        <span className="text-sm text-pw-ink2" data-testid="stream-status">
          {status === "live" ? "Live" : "Reconnecting…"}
        </span>
      </header>
      <main id="main" className="mx-auto flex w-full max-w-3xl min-w-0 flex-1 flex-col gap-5 p-5">
        {v.better && <BetterVersion better={v.better} heading={v.showMath ? "h2" : "h1"} className="md:grid-cols-2" />}
        {(v.showMath || !v.better) && (
          <h1 className="m-0 font-serif text-[2rem] leading-tight font-medium text-pw-ink">{v.prospect ? `${v.prospect}'s Numbers` : "Your Numbers"}</h1>
        )}
        {!v.showMath && !v.better && (
          <p className="m-0 rounded-[14px] bg-pw-surface p-5 text-pw-ink2" data-testid="waiting">
            The numbers from your conversation show here when they are shared with you.
          </p>
        )}
        {v.showMath && (
          <>
            {v.goal && (v.goal.amount || v.goal.why) && (
              <section className="rounded-[14px] bg-pw-surface p-5">
                <p className={`${label} text-pw-ink2`}>Your Goal</p>
                <p className="m-0 mt-1 text-pw-ink">
                  {v.goal.amount ? <b>{money(v.goal.amount)} </b> : null}
                  {v.goal.why}
                </p>
              </section>
            )}
            {v.gap && (
              <section className="rounded-[14px] border-2 border-pw-good bg-pw-good-bg p-5" data-testid="gap">
                <p className={`${label} text-pw-good`}>Where It Slips · {LEVER_NAMES[v.gap.lever]}</p>
                <p className="m-0 mt-1 text-pw-ink">{v.gap.evidence}</p>
              </section>
            )}
            <section>
              <p className={`${label} mb-2 text-pw-ink2`}>What You Told Us</p>
              {said.length === 0 ? (
                <p className="m-0 rounded-[14px] bg-pw-surface p-5 text-pw-ink2">Nothing yet.</p>
              ) : (
                <ul className="m-0 list-none overflow-hidden rounded-[14px] bg-pw-surface p-0" data-testid="said">
                  {said.map((n) => (
                    <li key={n.key} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-t border-pw-line px-5 py-3 first:border-t-0">
                      <span className="font-bold text-pw-ink">{n.name}</span>
                      <span className="font-serif text-xl text-pw-ink tabular-nums">{n.value}</span>
                      {n.quote && <span className="w-full text-sm break-words text-pw-ink2">“{n.quote}”</span>}
                    </li>
                  ))}
                </ul>
              )}
              {v.work?.total && (
                <p className="mt-3 mb-0 rounded-[14px] bg-pw-surface p-5 text-pw-ink" data-testid="work-total">
                  The work done by hand comes to <b>{money(v.work.total.cost.week)} a week</b>, or {money(v.work.total.cost.year)} a year.
                </p>
              )}
            </section>
          </>
        )}
      </main>
    </div>
  );
}
