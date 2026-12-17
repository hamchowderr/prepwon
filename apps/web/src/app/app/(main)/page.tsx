import { Sparkles } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Panel, primaryAction, SampleNote } from "@/components/app/parts";
import { LEVERS, NEXT_CALL, QUESTIONS, SOURCES, TIMELINE } from "@/lib/sample";

export const metadata: Metadata = { title: "Home" };

/** The next call's brief, from the "D" direction (DirD2Night / DirD2Paper). */
export default function HomePage() {
  const call = NEXT_CALL;
  return (
    <div className="grid min-h-[calc(100svh-3rem)] xl:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="mx-auto flex w-full max-w-[46rem] flex-col gap-7 px-5 pt-6 pb-28 sm:px-8 lg:px-10">
        <SampleNote>Sample brief. Your next booked call shows here once your calendar is connected.</SampleNote>
        <div className="flex flex-col gap-3">
          <p className="m-0 font-mono text-[0.8125rem] text-pw-ink3">
            {call.time} AM · {call.platform} · {call.contact}, {call.role.toLowerCase()} · from {call.bookedVia}
          </p>
          <h1 className="m-0 font-serif text-[2.25rem] leading-[1.08] font-medium tracking-[-0.01em] text-pw-ink sm:text-[2.875rem]">
            {call.business} answers four calls in ten. <span className="text-pw-ink3">The rest go to voicemail.</span>
          </h1>
          <p className="m-0 text-base leading-relaxed text-pw-ink2 sm:text-[1.0625rem]">
            A 6-person flooring crew. Three Google ads point at a contact page with no phone number above the fold. Their
            booking form says: <span className="text-pw-ink">“we miss calls when we&apos;re on jobs.”</span>
          </p>
        </div>

        <Panel className="flex flex-col gap-4 p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="m-0 text-sm font-bold text-pw-ink2">What it is likely costing them</h2>
            <span className="font-mono text-xs text-pw-ink3">15 missed calls × 18% close × $2,800</span>
          </div>
          <p className="m-0 font-serif text-[3.25rem] leading-none font-medium text-pw-ink tabular-nums">
            $7,560 <span className="font-serif text-xl text-pw-ink3">a month</span>
          </p>
          <ul className="m-0 flex list-none flex-col gap-2.5 border-t border-pw-line p-0 pt-4">
            {LEVERS.map((lever) => (
              <li key={lever.name} className="grid grid-cols-[8.5rem_1fr_auto] items-center gap-3 text-sm sm:grid-cols-[10rem_1fr_11rem]">
                <span className="text-pw-ink2">{lever.name}</span>
                <span className="h-1.5 overflow-hidden rounded-full bg-pw-panel" aria-hidden="true">
                  <span className="block h-full rounded-full bg-pw-bar" style={{ width: `${lever.fill * 100}%` }} />
                </span>
                <span className="text-right">
                  <b className="font-bold text-pw-ink tabular-nums">{lever.value}</b>{" "}
                  <span className="text-xs text-pw-ink3">{lever.note}</span>
                </span>
              </li>
            ))}
          </ul>
        </Panel>

        <section className="flex flex-col">
          <h2 className="m-0 border-b border-pw-line pb-2 font-serif text-[1.75rem] font-medium text-pw-ink">Ask these three, in order</h2>
          <ol className="m-0 list-none p-0">
            {QUESTIONS.map((q, i) => (
              <li key={q.ask} className="grid grid-cols-[2rem_1fr] gap-3 border-b border-pw-line py-4">
                <span className="font-serif text-2xl text-pw-ink3">{i + 1}</span>
                <div>
                  <p className="m-0 font-serif text-[1.375rem] leading-snug text-pw-ink">“{q.ask}”</p>
                  <p className="m-0 mt-1.5 text-sm text-pw-ink2">{q.why}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section className="flex flex-col gap-2">
          <h2 className="m-0 font-serif text-[1.75rem] font-medium text-pw-ink">If the numbers hold, offer this first</h2>
          <p className="m-0 text-base leading-relaxed text-pw-ink2">
            <b className="text-pw-ink">Missed-call text-back.</b> It answers the leak they already named and pays back in under
            a month at your price. Keep <b className="text-pw-ink">AI receptionist</b> for if most missed calls come during jobs,
            not after hours.
          </p>
        </section>

        <div className="sticky bottom-4 z-[5] mx-auto flex flex-wrap items-center gap-3 rounded-[14px] border border-pw-line bg-pw-surface py-2 pr-2 pl-4 shadow-lg">
          <span className="text-sm text-pw-ink">Bot joins {call.platform} at 10:29</span>
          <span className="font-mono text-xs text-pw-ink3">in 11 min</span>
          <Link href="/app/live" className={primaryAction}>
            Open the call room
          </Link>
        </div>
      </div>

      <aside aria-label="Lead" className="flex flex-col border-t border-pw-line bg-pw-surface xl:border-t-0 xl:border-l">
        <div className="flex flex-col gap-4 p-5">
          <div className="flex items-center gap-3">
            <span className="flex size-10 items-center justify-center rounded-full bg-pw-panel text-sm font-bold text-pw-ink">DO</span>
            <div className="leading-tight">
              <p className="m-0 font-bold text-pw-ink">{call.contact}</p>
              <p className="m-0 text-sm text-pw-ink3">
                {call.role} · {call.business}
              </p>
            </div>
          </div>
          <ul className="m-0 flex list-none flex-col gap-1.5 p-0 text-sm">
            {TIMELINE.map((t) => (
              <li key={t.what} className="flex items-center gap-2">
                <span className={t.done ? "size-2 rounded-full bg-pw-accent" : "size-2 rounded-full bg-pw-line"} aria-hidden="true" />
                <span className="flex-1 text-pw-ink2">{t.what}</span>
                <span className="font-mono text-xs text-pw-ink3">{t.at}</span>
              </li>
            ))}
          </ul>
          <details open className="text-sm">
            <summary className="cursor-pointer font-semibold text-pw-ink">Where the brief got this · {SOURCES.length}</summary>
            <ul className="mt-2 flex flex-col gap-2 pl-4 text-pw-ink2">
              {SOURCES.map((s) => (
                <li key={s.fact}>
                  {s.fact}{" "}
                  <span className="rounded border border-pw-line px-1 font-mono text-xs text-pw-ink3">{s.where}</span>
                </li>
              ))}
            </ul>
          </details>
        </div>
        <div className="flex flex-1 flex-col border-t border-pw-line bg-pw-panel">
          <div className="flex items-center justify-between gap-2 border-b border-pw-line px-5 py-3">
            <h2 className="m-0 flex items-center gap-2 text-sm font-bold text-pw-ink">
              <span className="flex size-6 items-center justify-center rounded-[6px] bg-pw-accent text-pw-on-accent">
                <Sparkles className="size-3.5" aria-hidden="true" />
              </span>
              Ask the agent
            </h2>
            <span className="text-xs text-pw-ink3">knows this brief</span>
          </div>
          <div className="flex flex-1 flex-col gap-3 p-5 text-sm">
            <p className="m-0 self-end rounded-[12px] bg-pw-hl px-3 py-2 text-pw-ink">Who else works the phones?</p>
            <p className="m-0 text-pw-ink2">
              A part-time office helper, mornings only.{" "}
              <span className="rounded border border-pw-line px-1 font-mono text-xs text-pw-ink3">page 3</span>
            </p>
          </div>
          <div className="p-4">
            <div className="flex items-center gap-2 rounded-[10px] border border-pw-line bg-pw-surface p-1.5 pl-3">
              <input
                disabled
                aria-label={`Ask about ${call.business}`}
                placeholder="Opens with your first booked call"
                className="min-w-0 flex-1 bg-transparent text-sm text-pw-ink outline-none placeholder:text-pw-ink3"
              />
              <button type="button" disabled className={primaryAction}>
                Ask
              </button>
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
}
