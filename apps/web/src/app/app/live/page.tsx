import { Check } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Chip, primaryAction, secondaryAction } from "@/components/app/parts";
import { liveNow } from "@/lib/server/calls";
import { services } from "@/lib/server/services";
import { requireOrg } from "@/lib/server/session";
import { LEVERS, LIVE_OFFERS, LIVE_TRANSCRIPT, NEXT_CALL } from "@/lib/sample";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Live Call" };
export const dynamic = "force-dynamic";

const STEPS = [
  { name: "Goal", state: "done" },
  { name: "Why it matters", state: "done" },
  { name: "Find the leak", state: "now" },
  { name: "Fix", state: "next" },
  { name: "Offer", state: "next" },
] as const;

/** The call on now, when a meeting bot is on one; otherwise a sample call that shows how the screen works. */
export default async function LiveCallPage() {
  const { org } = await requireOrg();
  const { control } = await services();
  const now = await liveNow(await control.openOrgDb(org.id));
  if (now?.bot) redirect(`/app/live/${now.bot.callId}`);
  const call = NEXT_CALL;
  return (
    <div className="flex min-h-svh flex-col">
      <header className="flex flex-wrap items-center gap-x-5 gap-y-2 bg-[#1e2033] px-5 py-3 text-[#f2eee6]">
        <Link href="/app" className="text-sm text-[#c3c1d3] underline">
          ← Back to the app
        </Link>
        <span className="flex items-center gap-2 font-mono text-base">
          <span className="size-2.5 rounded-full bg-[#e5484d]" aria-hidden="true" />
          18:42
        </span>
        <span className="font-bold">
          {call.contact} <span className="font-normal text-[#c3c1d3]">· {call.business} · {call.platform}</span>
        </span>
        <span className="rounded-full bg-[#fdcc5c] px-2 py-0.5 font-mono text-xs text-[#1e2033]">Sample call</span>
        <ol className="m-0 ml-auto flex list-none flex-wrap gap-1.5 p-0" aria-label="Call steps">
          {STEPS.map((s) => (
            <li
              key={s.name}
              aria-current={s.state === "now" ? "step" : undefined}
              className={cn(
                "flex items-center gap-1 rounded-full px-3 py-1 text-sm",
                s.state === "done" && "bg-white/10 text-[#f2eee6]",
                s.state === "now" && "bg-[#fdcc5c] font-bold text-[#1e2033]",
                s.state === "next" && "bg-white/5 text-[#c3c1d3]",
              )}
            >
              {s.state === "done" && <Check className="size-3.5" aria-label="done" />}
              {s.name}
            </li>
          ))}
        </ol>
        <span className="text-xs text-[#c3c1d3]">You 38% · {call.contact.split(" ")[0]} 62%</span>
      </header>

      <main id="main" className="grid flex-1 gap-5 p-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <div className="flex min-w-0 flex-col gap-4">
          <section className="rounded-[14px] bg-[#3b426d] p-6 text-[#fbf6ee]">
            <p className="m-0 text-xs font-bold tracking-[0.08em] text-[#fdcc5c] uppercase">Ask next</p>
            <h1 className="m-0 mt-2 font-serif text-[1.75rem] leading-tight font-medium sm:text-[2.125rem]">
              “When a call goes to voicemail after 5, how many of those people ever call back?”
            </h1>
            <p className="m-0 mt-3 text-[0.9375rem] text-[#e9e2f2]">
              She said 140 calls a month and the office closes at 5. The money is in how many after-hours callers you lose.
            </p>
            <div className="mt-4 border-t border-white/20 pt-3 text-sm text-[#e9e2f2]">
              <p className="m-0">
                <b className="text-[#f2b89a]">or</b> “Who picks up the phone when you&apos;re on a job?”
              </p>
              <p className="m-0 mt-1">
                <b className="text-[#f2b89a]">or</b> “How fast do you text back a missed call today?”
              </p>
            </div>
          </section>
          <section className="flex flex-wrap items-center justify-between gap-4 rounded-[14px] border-2 border-pw-good bg-pw-good-bg p-5">
            <div className="max-w-[26rem]">
              <p className="m-0 text-xs font-bold tracking-[0.08em] text-pw-good uppercase">Leak confirmed · 2 min ago</p>
              <p className="m-0 mt-1 text-[0.9375rem] text-pw-ink">
                About 30 calls a month hit voicemail after hours. She thinks half never call back. 15 × 18% close × $2,800.
              </p>
            </div>
            <p className="m-0 font-serif text-[2.25rem] font-medium text-pw-good">$7,560/mo</p>
          </section>
          <section>
            <p className="m-0 mb-2 text-xs font-bold tracking-[0.08em] text-pw-ink2 uppercase">Still to hear · 3 left</p>
            <div className="flex flex-wrap gap-2 text-sm">
              {["Close rate on quotes · using 18% from the report", "Jobs per customer · est 1.1", "Margin · est 38%"].map((t) => (
                <span key={t} className="rounded-[8px] border border-dashed border-pw-ink3 px-2.5 py-1 text-pw-ink2">
                  {t}
                </span>
              ))}
            </div>
          </section>
          <section aria-label="Transcript" className="mt-auto rounded-[14px] border border-pw-line bg-pw-surface p-4 text-[0.9375rem]">
            {LIVE_TRANSCRIPT.map((line, i) => (
              <p key={i} className="m-0 py-0.5 text-pw-ink2">
                <b className="text-pw-ink">{line.who}</b> {line.said}
                {line.mark && <mark className="rounded bg-[#fdeab0] px-1 text-[#1e2033]">{line.mark}</mark>}
                {line.after}
              </p>
            ))}
          </section>
        </div>

        <div className="flex min-w-0 flex-col gap-4">
          <section>
            <div className="mb-2 flex flex-wrap justify-between gap-2 text-xs font-bold tracking-[0.08em] text-pw-ink2 uppercase">
              <h2 className="m-0 text-xs font-bold">Her five levers</h2>
              <span>Said = she said it · Est = from the report</span>
            </div>
            <ul className="m-0 list-none overflow-hidden rounded-[14px] border border-pw-line bg-pw-surface p-0">
              {LEVERS.map((l, i) => (
                <li
                  key={l.name}
                  className={cn(
                    "grid grid-cols-[1fr_auto] items-center gap-3 border-t border-pw-line px-4 py-3 first:border-t-0 sm:grid-cols-[9rem_6rem_4rem_1fr_7rem]",
                    i === 1 && "bg-pw-hl",
                  )}
                >
                  <span className="font-bold text-pw-ink">{l.name}</span>
                  <span className="font-serif text-xl text-pw-ink tabular-nums">{l.value}</span>
                  <span className="hidden sm:block">
                    <Chip tone={l.source === "Said" ? "accent" : "plain"}>{l.source === "Said" ? "SAID" : "EST"}</Chip>
                  </span>
                  <span className="hidden h-1.5 overflow-hidden rounded-full bg-pw-panel sm:block" aria-hidden="true">
                    <span className="block h-full rounded-full bg-pw-good" style={{ width: `${i === 1 ? 100 : l.fill * 100}%` }} />
                  </span>
                  <span className="text-right font-bold text-pw-good max-sm:col-span-2">{l.yearly}</span>
                </li>
              ))}
            </ul>
          </section>
          <section>
            <div className="mb-2 flex justify-between text-xs font-bold tracking-[0.08em] text-pw-ink2 uppercase">
              <h2 className="m-0 text-xs font-bold">Best offers right now</h2>
              <span>From your playbook</span>
            </div>
            <ol className="m-0 flex list-none flex-col gap-2 p-0">
              {LIVE_OFFERS.map((o, i) => (
                <li
                  key={o.name}
                  className={cn(
                    "grid grid-cols-[2rem_1fr_auto] items-center gap-3 rounded-[14px] border border-pw-line bg-pw-surface px-4 py-3",
                    i === 0 && "border-2 border-pw-good shadow-[0_0_0_4px_var(--pw-good-bg)]",
                  )}
                >
                  <span className="font-serif text-2xl text-pw-ink">{i + 1}</span>
                  <span className="leading-tight">
                    <span className="block">
                      <b className="text-pw-ink">{o.name}</b> <span className="text-sm text-pw-ink3">{o.lever}</span>
                    </span>
                    <span className="text-sm text-pw-ink2">{o.detail}</span>
                  </span>
                  <span className="flex flex-col items-end gap-1">
                    <span className="font-serif text-xl text-pw-good">{o.value}</span>
                    <Chip tone={i === 0 ? "good" : i === 1 ? "live" : "plain"}>{o.fit}</Chip>
                  </span>
                </li>
              ))}
            </ol>
          </section>
        </div>
      </main>

      <footer className="flex flex-wrap items-center gap-3 border-t border-pw-line bg-pw-surface px-5 py-3">
        <p className="m-0 text-sm text-pw-ink2">
          {call.contact.split(" ")[0]} sees: <b className="text-pw-ink">Your five levers</b> · numbers she said, no prices yet
        </p>
        <span className="ml-auto flex gap-2">
          <Link href="/app/report" className={secondaryAction}>
            Open Report
          </Link>
          <Link href="/app/calls" className={primaryAction}>
            End call and review →
          </Link>
        </span>
      </footer>
    </div>
  );
}
