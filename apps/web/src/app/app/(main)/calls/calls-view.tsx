"use client";

import { Check, Circle, Play } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Chip, Panel, PanelHead, primaryAction, SampleNote, secondaryAction } from "@/components/app/parts";
import { PAST_CALLS, SERVICES, SUMMARY, TRANSCRIPT } from "@/lib/sample";
import { cn } from "@/lib/utils";

const STEPS = ["Objective", "Why it matters", "Find the leak", "Solution", "Offer"];
const OUTCOMES = ["Won", "Follow-up", "Lost"] as const;

/** Past calls with the recording, summary, transcript, outcome and follow-up (Calls.html). */
export function CallsView() {
  const [tab, setTab] = useState<"live" | "past">("past");
  const [selected, setSelected] = useState(PAST_CALLS[0]!.id);
  const [outcome, setOutcome] = useState<(typeof OUTCOMES)[number]>("Won");
  const [query, setQuery] = useState("");
  const call = PAST_CALLS.find((c) => c.id === selected)!;
  const lines = TRANSCRIPT.filter((t) => t.said.toLowerCase().includes(query.trim().toLowerCase()));

  return (
    <div className="flex flex-col gap-5 px-5 py-6 sm:px-8">
      <SampleNote />
      <div className="grid gap-5 lg:grid-cols-[17rem_minmax(0,1fr)]">
        <div className="flex flex-col gap-3">
          <div role="tablist" aria-label="Calls" className="grid grid-cols-2 rounded-[10px] border border-pw-line bg-pw-panel p-1">
            {(["live", "past"] as const).map((t) => (
              <button
                key={t}
                role="tab"
                type="button"
                aria-selected={tab === t}
                onClick={() => setTab(t)}
                className={cn(
                  "min-h-9 cursor-pointer rounded-[8px] border-0 bg-transparent text-sm text-pw-ink2",
                  tab === t && "bg-pw-surface font-bold text-pw-ink",
                )}
              >
                {t === "live" ? "Live · 0" : "Past calls"}
              </button>
            ))}
          </div>
          {tab === "live" ? (
            <p className="m-0 rounded-[10px] border border-pw-line p-4 text-sm text-pw-ink2">
              No call is live. When a bot joins a call it shows here, and the live screen opens.
            </p>
          ) : (
            <>
              <label className="sr-only" htmlFor="call-search">
                Search what was said
              </label>
              <input
                id="call-search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search what was said"
                className="min-h-10 rounded-[8px] border border-pw-ink3 bg-pw-surface px-3 text-sm text-pw-ink placeholder:text-pw-ink3"
              />
              <ul className="m-0 flex list-none flex-col gap-1 p-0">
                {PAST_CALLS.map((c) => (
                  <li key={c.id}>
                    <button
                      type="button"
                      onClick={() => setSelected(c.id)}
                      aria-current={c.id === selected ? "true" : undefined}
                      className={cn(
                        "flex w-full cursor-pointer flex-col items-start gap-1 rounded-[10px] border border-transparent bg-transparent p-3 text-left",
                        c.id === selected ? "border-pw-line bg-pw-hl" : "hover:bg-pw-hl",
                      )}
                    >
                      <span className="font-bold text-pw-ink">{c.business}</span>
                      <span className="text-xs text-pw-ink3">{c.when}</span>
                      <Chip tone={c.tone}>{c.outcome}</Chip>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>

        <div className="flex min-w-0 flex-col gap-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="m-0 text-xs text-pw-ink3">{call.when} · Google Meet · You</p>
              <h1 className="m-0 font-serif text-[2.25rem] leading-tight font-medium text-pw-ink">{call.business}</h1>
              <p className="m-0 text-sm text-pw-ink2">
                Priya Shah, Office manager ·{" "}
                <Link href="/app/report" className="font-bold underline">
                  Open the report
                </Link>
              </p>
            </div>
            <ol className="m-0 flex list-none flex-wrap gap-x-3 gap-y-1 p-0 text-sm" aria-label="Call steps">
              {STEPS.map((s, i) => (
                <li key={s} className={cn("flex items-center gap-1", i < 4 ? "text-pw-ink" : "text-pw-warn")}>
                  {i < 4 ? <Check className="size-3.5" aria-label="done" /> : <Circle className="size-3.5" aria-label="missed" />}
                  {s}
                </li>
              ))}
            </ol>
          </div>

          <Panel className="flex items-center gap-4 p-4">
            <button type="button" disabled aria-label="Play the recording" className={cn(primaryAction, "size-10 rounded-full p-0")}>
              <Play className="size-4" />
            </button>
            <div className="relative h-1.5 flex-1 rounded-full bg-pw-panel" aria-hidden="true">
              <span className="absolute inset-y-0 left-0 w-[14%] rounded-full bg-pw-bar" />
              <span className="absolute -top-1.5 left-[33%] h-4 w-0.5 bg-pw-warn" />
              <span className="absolute -top-1.5 left-[62%] h-4 w-0.5 bg-pw-warn" />
            </div>
            <span className="font-mono text-sm text-pw-ink2">05:12 / 38:04</span>
          </Panel>

          <div className="grid gap-4 2xl:grid-cols-[minmax(0,1fr)_22rem]">
            <div className="flex min-w-0 flex-col gap-4">
              <Panel>
                <PanelHead title="Summary" />
                <ul className="m-0 flex flex-col gap-1.5 px-5 pb-4 pl-9 text-sm text-pw-ink2">
                  {SUMMARY.map((s) => (
                    <li key={s}>{s}</li>
                  ))}
                </ul>
              </Panel>
              <Panel>
                <PanelHead title="Transcript" aside={query ? `${lines.length} lines match` : "Click a time to jump there"} />
                <ul className="m-0 list-none p-0">
                  {lines.map((t) => (
                    <li key={t.at} className="grid grid-cols-[3.5rem_1fr] gap-3 border-t border-pw-line px-5 py-3 text-sm">
                      <span className="font-mono text-xs text-pw-ink3 underline">{t.at}</span>
                      <div>
                        <p className={cn("m-0 text-xs font-bold", t.them ? "text-pw-warn" : "text-pw-ink")}>{t.who}</p>
                        <p className="m-0 text-pw-ink2">{t.said}</p>
                      </div>
                    </li>
                  ))}
                </ul>
              </Panel>
            </div>

            <div className="flex flex-col gap-4">
              <Panel className="border-pw-accent p-5">
                <h2 className="m-0 mb-3 text-base font-extrabold text-pw-ink">How did it end?</h2>
                <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Outcome">
                  {OUTCOMES.map((o) => (
                    <button
                      key={o}
                      type="button"
                      role="radio"
                      aria-checked={outcome === o}
                      onClick={() => setOutcome(o)}
                      className={cn(secondaryAction, "px-2", outcome === o && "border-2 border-pw-accent bg-pw-hl")}
                    >
                      {o}
                    </button>
                  ))}
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
                  <label className="flex flex-col gap-1 font-semibold text-pw-ink2">
                    Service
                    <select className="min-h-10 rounded-[8px] border border-pw-ink3 bg-pw-surface px-2 text-pw-ink">
                      {SERVICES.map((s) => (
                        <option key={s.name}>{s.name}</option>
                      ))}
                    </select>
                  </label>
                  <label className="flex flex-col gap-1 font-semibold text-pw-ink2">
                    Amount
                    <input
                      defaultValue="$1,500 + $497/mo"
                      className="min-h-10 rounded-[8px] border border-pw-ink3 bg-pw-surface px-2 text-pw-ink"
                    />
                  </label>
                </div>
                <p className="m-0 mt-3 text-xs text-pw-ink3">Saves here and moves the CRM opportunity once a CRM is connected.</p>
                <button type="button" disabled className={cn(primaryAction, "mt-3 w-full")}>
                  Save outcome
                </button>
              </Panel>
              <Panel className="p-5">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <h2 className="m-0 text-base font-extrabold text-pw-ink">Follow-up email</h2>
                  <Chip tone="live">Draft · not sent</Chip>
                </div>
                <p className="m-0 mb-2 text-xs text-pw-ink3">To priya@brightsmile.example</p>
                <div className="rounded-[10px] border border-pw-line bg-pw-panel p-3 text-sm leading-relaxed text-pw-ink2">
                  <p className="m-0">Hi Priya,</p>
                  <p className="m-0 mt-2">
                    Thanks for the time today. You said about half of after-hours calls don&apos;t get a call back the same day,
                    and that 8 to 10 more consults a month is realistic if they did.
                  </p>
                  <p className="m-0 mt-2">Here is the AI receptionist trial we talked about…</p>
                </div>
                <div className="mt-3 flex gap-2">
                  <button type="button" disabled className={secondaryAction}>
                    Edit
                  </button>
                  <button type="button" disabled className={primaryAction}>
                    Approve and send
                  </button>
                </div>
              </Panel>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
