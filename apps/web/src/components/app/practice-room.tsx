"use client";

import { usePersistentUserChoices } from "@livekit/components-react";
import { Phone } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { AgentAudioVisualizerAura } from "@/components/agents-ui/agent-audio-visualizer-aura";
import { AgentChatTranscript } from "@/components/agents-ui/agent-chat-transcript";
import { AgentDisconnectButton } from "@/components/agents-ui/agent-disconnect-button";
import { AgentSessionProvider } from "@/components/agents-ui/agent-session-provider";
import { AgentTrackControl } from "@/components/agents-ui/agent-track-control";
import { StartAudioButton } from "@/components/agents-ui/start-audio-button";
import { Panel, PanelHead, primaryAction, secondaryAction } from "@/components/app/parts";
import { clock } from "@/lib/practice";
import { startNow } from "@/lib/practice-start";
import { useVoiceCall, type VoiceRoom } from "@/lib/voice-call";

/** `owner` comes with a call that has no booking: they are made up when it starts. */
type Session = VoiceRoom & { id: string; owner?: { name: string; business: string } };
type Phase = { at: "before"; problem?: string } | { at: "starting" } | { at: "call"; session: Session } | { at: "ended"; id: string; seconds: number };

const NOT_STARTED = "The practice call could not start. Try again in a moment.";
const NOT_CONNECTED = "The call did not connect. Check your internet connection, then try again.";

/** The rep's screen for a practice call: the AI owner on one side, questions to ask on the other. */
export function PracticeRoom({
  start: { url, body: choice },
  back,
  reviews,
  owner: expected,
  business: expectedBusiness,
  questions,
}: {
  /** Where a call is started, and what is sent there. */
  start: { url: string; body?: unknown };
  back: { href: string; label: string };
  /** The address reviews sit under. */
  reviews: string;
  /** Who the rep calls, or what is known of them before the call. */
  owner: string;
  business: string | null;
  questions: { title: string; problemsTitle: string; problems: string[]; numbers: string[] };
}) {
  const [phase, setPhase] = useState<Phase>({ at: "before" });
  const [met, setMet] = useState<Session["owner"]>();
  const owner = met?.name ?? expected;
  const business = met?.business ?? expectedBusiness;

  async function start() {
    setPhase({ at: "starting" });
    const sent = choice === undefined ? {} : { headers: { "content-type": "application/json" }, body: JSON.stringify(choice) };
    const res = await fetch(url, { method: "POST", ...sent }).catch(() => null);
    const body = (await res?.json().catch(() => null)) as (Session & { message?: string }) | null;
    if (res?.ok && body) {
      setMet(body.owner);
      return setPhase({ at: "call", session: body });
    }
    // The server's own words for a reached cap or a missing report; anything else gets the general line.
    const known = res?.status === 429 || res?.status === 409;
    setPhase({ at: "before", problem: (known && body?.message) || NOT_STARTED });
  }

  // Start The Call was already pressed on the Practice page.
  const arrived = useRef(false);
  useEffect(() => {
    if (arrived.current) return;
    arrived.current = true;
    if (startNow(window.location.pathname + window.location.search)) void start();
  });

  return (
    <div className="flex min-h-svh flex-col">
      <header className="flex flex-wrap items-center gap-x-5 gap-y-2 border-b border-pw-line bg-pw-surface px-5 py-3 text-pw-ink">
        <Link href={back.href} className="text-sm text-pw-ink2 underline">
          ← {back.label}
        </Link>
        <span className="font-bold">Practice Call</span>
      </header>
      <main id="main" className="grid flex-1 content-start gap-5 p-5 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <Panel className="flex min-w-0 flex-col items-center gap-4 px-5 py-6 text-center text-pw-ink lg:min-h-[32rem] lg:justify-center">
          <div className="flex max-w-full flex-col gap-1">
            <h1 className="m-0 font-serif text-[2rem] leading-tight font-medium break-words">{owner}</h1>
            {business && <p className="m-0 break-words text-pw-ink2">{business}</p>}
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
                <p className="m-0 max-w-md text-[0.9375rem] text-pw-ink2">
                  You talk to an AI playing the owner. What you both say is saved as text, with no audio, and the call ends at 15 minutes.
                </p>
              )}
              {phase.at === "before" && phase.problem && (
                <p role="alert" className="m-0 max-w-md rounded-pw-10 bg-pw-warn-bg px-4 py-2 text-sm text-pw-warn">
                  {phase.problem}
                </p>
              )}
              <div className="flex flex-wrap justify-center gap-3">
                {phase.at === "ended" && (
                  <Link href={`${reviews}/${phase.id}`} className={primaryAction}>
                    See The Review
                  </Link>
                )}
                <button
                  type="button"
                  onClick={start}
                  disabled={phase.at === "starting"}
                  className={phase.at === "ended" ? secondaryAction : primaryAction}
                >
                  <Phone className="size-4" aria-hidden="true" />
                  {phase.at === "ended" ? "Practice Again" : phase.at === "starting" ? "Starting…" : "Start The Call"}
                </button>
              </div>
            </>
          )}
        </Panel>

        <Panel className="min-w-0 self-start">
          <PanelHead title={questions.title} />
          <Questions title={questions.problemsTitle} items={questions.problems} />
          <Questions title="Numbers To Ask" items={questions.numbers} />
          {questions.problems.length + questions.numbers.length === 0 && (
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

function Face({ initial }: { initial: string }) {
  return (
    <span className="flex size-24 items-center justify-center rounded-full bg-pw-accent font-serif text-4xl text-pw-on-accent" aria-hidden="true">
      {initial}
    </span>
  );
}

/** One call in one LiveKit room. Its token works once, so a new attempt is a new session and a new mount. */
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
  const call = useVoiceCall(session);
  const { state, start, mic } = call;
  const { room } = call.session;
  const { userChoices, saveAudioInputDeviceId } = usePersistentUserChoices();
  const asked = useRef(false);
  const hungUp = useRef(false);
  const since = useRef<number | null>(null);
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    if (asked.current) return;
    asked.current = true;
    // The microphone picked last time. Not exact, so an unplugged one gives way to the computer's own choice.
    void room.switchActiveDevice("audioinput", userChoices.audioDeviceId, false);
    start();
  }, [start, room, userChoices.audioDeviceId]);

  useEffect(() => {
    if (state === "connected") {
      since.current ??= Date.now();
      const from = since.current;
      const tick = setInterval(() => setSeconds(Math.floor((Date.now() - from) / 1000)), 500);
      return () => clearInterval(tick);
    }
    // A call that drops after it connected has ended; one that never connected has failed.
    if (state === "failed") onStop(hungUp.current ? undefined : NOT_CONNECTED);
    if (state === "ended") onEnd(Math.round((Date.now() - (since.current ?? Date.now())) / 1000));
  }, [state, onEnd, onStop]);

  const live = state === "connected";
  // The browser is still asking. Unmuting is pending too, but by then there is a track.
  const asking = mic.pending && !mic.track;
  return (
    <AgentSessionProvider session={call.session}>
      <div className="relative flex items-center justify-center" aria-hidden="true">
        {/* The app marks light mode with an attribute, not the `dark` class Aura looks for. */}
        <AgentAudioVisualizerAura
          size="lg"
          // Aura's noise tints its whole square a little; the mask keeps that edge from showing on a light panel.
          className="[mask-image:radial-gradient(closest-side,black_85%,transparent)]"
          state={call.owner.state}
          audioTrack={call.owner.track}
          themeMode={document.documentElement.dataset.pwMode === "light" ? "light" : "dark"}
        />
        <span className="absolute font-serif text-4xl">{initial}</span>
      </div>
      <p role="status" className="m-0 font-bold">
        {!live ? "Ringing…" : asking ? "Allow Your Microphone To Talk" : mic.on || mic.pending ? "On The Call" : "You Are Muted"}
      </p>
      <p role="timer" className="m-0 font-mono text-2xl tabular-nums">
        {clock(seconds)}
      </p>
      {mic.problem && (
        <div role="alert" className="flex max-w-md flex-col items-center gap-2 rounded-pw-10 bg-pw-warn-bg px-4 py-3 text-sm text-pw-warn">
          <p className="m-0">{mic.problem}</p>
          <button type="button" onClick={() => mic.set(true)} className="cursor-pointer border-0 bg-transparent font-bold text-pw-warn underline">
            Try The Microphone Again
          </button>
        </div>
      )}
      <div className="flex flex-wrap items-center justify-center gap-3">
        <div role="group" aria-label="Microphone">
          <AgentTrackControl
            kind="audioinput"
            source="microphone"
            variant="outline"
            pressed={mic.on}
            pending={mic.pending}
            audioTrack={mic.track}
            onPressedChange={mic.set}
            onActiveDeviceChange={saveAudioInputDeviceId}
            onMediaDeviceError={mic.failed}
          />
        </div>
        <AgentDisconnectButton
          onClick={() => {
            hungUp.current = true;
          }}
        >
          End Call
        </AgentDisconnectButton>
        {/* Shown only when the browser holds back sound until a click. */}
        <StartAudioButton label="Turn On Sound" variant="outline" />
      </div>
      <div className="flex h-64 w-full min-w-0 flex-col border-t border-pw-line pt-4 text-left text-[0.9375rem]">
        {call.messages.length ? (
          <AgentChatTranscript messages={call.messages} />
        ) : (
          <p className="m-0 text-center text-sm text-pw-ink3">What you both say appears here.</p>
        )}
      </div>
    </AgentSessionProvider>
  );
}
