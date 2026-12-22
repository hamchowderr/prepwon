"use client";

import { type MicIssue, useThunderPhone } from "@thunderphone/widget";
import { Mic, MicOff, Phone, PhoneOff } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Panel, PanelHead, primaryAction, secondaryAction } from "@/components/app/parts";
import { clock } from "@/lib/practice";
import { cn } from "@/lib/utils";

type Session = { id: string; code: string; publishableKey: string };
type Phase = { at: "before"; problem?: string } | { at: "starting" } | { at: "call"; session: Session } | { at: "ended"; id: string; seconds: number };

/** A secondary button on the call's dark panel. */
const onDark = "border-[#c3c1d3] text-[#fbf6ee] hover:bg-white/10";
const NOT_STARTED = "The practice call could not start. Try again in a moment.";
const NOT_CONNECTED = "The call did not connect. Check your internet connection, then try again.";

/** The rep's screen for a practice call: the AI owner on one side, the report's questions on the other. */
export function PracticeRoom({
  bookingId,
  owner,
  business,
  problems,
  numbers,
}: {
  bookingId: string;
  owner: string;
  business: string | null;
  problems: string[];
  numbers: string[];
}) {
  const [phase, setPhase] = useState<Phase>({ at: "before" });
  const back = `/app/report/${bookingId}`;

  async function start() {
    setPhase({ at: "starting" });
    const res = await fetch(`/api/practice/${bookingId}`, { method: "POST" }).catch(() => null);
    const body = (await res?.json().catch(() => null)) as (Session & { message?: string }) | null;
    if (res?.ok && body) return setPhase({ at: "call", session: body });
    // The server's own words for a reached cap or a missing report; anything else gets the general line.
    const known = res?.status === 429 || res?.status === 409;
    setPhase({ at: "before", problem: (known && body?.message) || NOT_STARTED });
  }

  return (
    <div className="flex min-h-svh flex-col">
      <header className="flex flex-wrap items-center gap-x-5 gap-y-2 bg-[#1e2033] px-5 py-3 text-[#f2eee6]">
        <Link href={back} className="text-sm text-[#c3c1d3] underline">
          ← Back To The Report
        </Link>
        <span className="font-bold">Practice Call</span>
      </header>
      <main id="main" className="grid flex-1 content-start gap-5 p-5 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <section className="flex min-w-0 flex-col items-center gap-5 rounded-pw-14 bg-[#3b426d] px-5 py-8 text-center text-[#fbf6ee] lg:min-h-[32rem] lg:justify-center">
          <div className="flex max-w-full flex-col gap-1">
            <h1 className="m-0 font-serif text-[2rem] leading-tight font-medium break-words">{owner}</h1>
            {business && <p className="m-0 break-words text-[#e9e2f2]">{business}</p>}
          </div>
          {phase.at === "call" ? (
            <ActiveCall
              key={phase.session.id}
              session={phase.session}
              initial={owner.slice(0, 1).toUpperCase()}
              onEnd={(seconds) => setPhase({ at: "ended", id: phase.session.id, seconds })}
              onStop={(problem) => setPhase({ at: "before", problem })}
            />
          ) : (
            <>
              <Face initial={owner.slice(0, 1).toUpperCase()} />
              {phase.at === "ended" ? (
                <p role="status" className="m-0">
                  Call ended after {clock(phase.seconds)}.
                </p>
              ) : (
                <p className="m-0 max-w-md text-[0.9375rem] text-[#e9e2f2]">
                  You talk to an AI playing the owner. The call is recorded and written down, and it ends at 15 minutes.
                </p>
              )}
              {phase.at === "before" && phase.problem && (
                <p role="alert" className="m-0 max-w-md rounded-pw-10 bg-pw-warn-bg px-4 py-2 text-sm text-pw-warn">
                  {phase.problem}
                </p>
              )}
              <div className="flex flex-wrap justify-center gap-3">
                {phase.at === "ended" && (
                  <Link href={`/app/practice/${bookingId}/${phase.id}`} className={primaryAction}>
                    See The Review
                  </Link>
                )}
                <button
                  type="button"
                  onClick={start}
                  disabled={phase.at === "starting"}
                  className={phase.at === "ended" ? cn(secondaryAction, onDark) : primaryAction}
                >
                  <Phone className="size-4" aria-hidden="true" />
                  {phase.at === "ended" ? "Practice Again" : phase.at === "starting" ? "Starting…" : "Start The Call"}
                </button>
              </div>
            </>
          )}
        </section>

        <Panel className="min-w-0 self-start">
          <PanelHead title="Questions From The Report" />
          <Questions title="Problems To Confirm" items={problems} />
          <Questions title="Numbers To Ask" items={numbers} />
          {problems.length + numbers.length === 0 && (
            <p className="m-0 px-4 pb-4 text-sm sm:px-5 text-pw-ink2">The report has no questions. Ask about their enquiries, and what happens to each one.</p>
          )}
        </Panel>
      </main>
    </div>
  );
}

function Questions({ title, items }: { title: string; items: string[] }) {
  if (items.length === 0) return null;
  return (
    <div className="px-4 pb-4 sm:px-5">
      <h3 className="m-0 text-xs font-bold text-pw-ink3">{title}</h3>
      <ul className="m-0 list-none p-0">
        {items.map((q) => (
          <li key={q} className="border-t border-pw-line py-2.5 text-[0.9375rem] break-words text-pw-ink first:border-t-0">
            {q}
          </li>
        ))}
      </ul>
    </div>
  );
}

function Face({ initial, className, ref }: { initial: string; className?: string; ref?: React.Ref<HTMLSpanElement> }) {
  return (
    <span className="relative flex size-28 items-center justify-center" aria-hidden="true">
      <span ref={ref} className={cn("absolute inset-0 rounded-full bg-white/15", className)} />
      <span className="relative flex size-24 items-center justify-center rounded-full bg-[#fbf6ee] font-serif text-4xl text-[#1e2033]">{initial}</span>
    </span>
  );
}

/** One connection to ThunderPhone. Its code works once, so a new attempt is a new session and a new mount. */
function ActiveCall({
  session,
  initial,
  onEnd,
  onStop,
}: {
  session: Session;
  initial: string;
  onEnd: (seconds: number) => void;
  /** The call never connected: the rep hung up while it rang, or it failed and `problem` says so. */
  onStop: (problem?: string) => void;
}) {
  const phone = useThunderPhone({ publishableKey: session.publishableKey, context: session.code, ringtone: true });
  const { state, connect, audioLevelRef } = phone;
  const asked = useRef(false);
  const hungUp = useRef(false);
  const since = useRef<number | null>(null);
  const [seconds, setSeconds] = useState(0);
  const halo = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (asked.current) return;
    asked.current = true;
    connect();
  }, [connect]);

  useEffect(() => {
    if (state === "connected") {
      since.current ??= Date.now();
      const from = since.current;
      const tick = setInterval(() => setSeconds(Math.floor((Date.now() - from) / 1000)), 500);
      return () => clearInterval(tick);
    }
    if (state !== "disconnected" && state !== "error") return;
    // A call that drops after it connected has ended; one that never connected has failed.
    if (since.current === null) onStop(hungUp.current ? undefined : NOT_CONNECTED);
    else onEnd(Math.round((Date.now() - since.current) / 1000));
  }, [state, onEnd, onStop]);

  // The halo grows with whoever is speaking, drawn outside React so the page does not re-render each frame.
  useEffect(() => {
    if (state !== "connected") return;
    let frame = 0;
    const draw = () => {
      if (halo.current) halo.current.style.transform = `scale(${1 + Math.min(1, audioLevelRef.current ?? 0) * 0.5})`;
      frame = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(frame);
  }, [state, audioLevelRef]);

  function hangUp() {
    hungUp.current = true;
    phone.disconnect();
  }

  const live = state === "connected";
  return (
    <>
      <Face ref={halo} initial={initial} className={live ? undefined : "motion-safe:animate-ping"} />
      <p role="status" className="m-0 font-bold">
        {live ? (phone.isMuted ? "You Are Muted" : "On The Call") : "Ringing…"}
      </p>
      <p role="timer" className="m-0 font-mono text-2xl tabular-nums">
        {clock(seconds)}
      </p>
      {phone.micIssue && <MicProblem issue={phone.micIssue} onRetry={phone.retryMic} />}
      <div className="flex flex-wrap justify-center gap-3">
        <button
          type="button"
          onClick={phone.toggleMute}
          disabled={!live}
          aria-pressed={phone.isMuted}
          className={cn(secondaryAction, onDark)}
        >
          {phone.isMuted ? <MicOff className="size-4" aria-hidden="true" /> : <Mic className="size-4" aria-hidden="true" />}
          {phone.isMuted ? "Unmute" : "Mute"}
        </button>
        <button type="button" onClick={hangUp} className={cn(primaryAction, "bg-[#c93a3f] text-white")}>
          <PhoneOff className="size-4" aria-hidden="true" />
          End Call
        </button>
      </div>
      {phone.audio}
    </>
  );
}

function MicProblem({ issue, onRetry }: { issue: MicIssue; onRetry: () => void }) {
  return (
    <div role="alert" className="flex max-w-md flex-col items-center gap-2 rounded-pw-10 bg-pw-warn-bg px-4 py-3 text-sm text-pw-warn">
      <p className="m-0">{issue.message}</p>
      {issue.kind !== "unsupported" && (
        <button type="button" onClick={onRetry} className="cursor-pointer border-0 bg-transparent font-bold text-pw-warn underline">
          Try The Microphone Again
        </button>
      )}
    </div>
  );
}
