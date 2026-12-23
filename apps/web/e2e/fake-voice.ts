import { type UseSessionReturn } from "@livekit/components-react";
import { ConnectionState, MediaDeviceFailure, Room } from "livekit-client";
import { useCallback, useMemo, useState } from "react";
import type { VoiceCall, VoiceRoom } from "@/lib/voice-call";

/**
 * Stands in for src/lib/voice-call.ts in browser tests (next.config.ts, PREPWON_FAKE_VOICE).
 * The page's `voice` search parameter picks how it goes: `blocked` connects with
 * the microphone blocked until it is tried again, `asking` connects while the
 * browser still asks for it, `down` never connects, `ringing` keeps ringing.
 */
export function useVoiceCall({ token }: VoiceRoom): VoiceCall {
  const room = useMemo(() => new Room(), []);
  const [state, setState] = useState<VoiceCall["state"]>("ringing");
  const [on, setOn] = useState(false);
  const [problem, setProblem] = useState<string>();
  const [said, setSaid] = useState<[owner: boolean, text: string][]>([]);
  // One function for the whole call, like the real one: the device menu is built again when it changes.
  const micFailed = useCallback(() => setProblem(MediaDeviceFailure.Other), []);
  const mode = () => new URLSearchParams(window.location.search).get("voice");
  const session = {
    room,
    connectionState: state === "connected" ? ConnectionState.Connected : ConnectionState.Connecting,
    isConnected: state === "connected",
    local: {},
    end: async () => setState((s) => (s === "connected" ? "ended" : "failed")),
  } as unknown as UseSessionReturn;
  return {
    session,
    state,
    owner: { state: state === "connected" ? "listening" : "connecting" },
    messages: said.map(([owner, message], i) => ({
      id: String(i),
      type: owner ? "agentTranscript" : "userTranscript",
      timestamp: i,
      message,
      // Speech, which screen readers do not repeat over the voice.
      attributes: { "lk.transcribed_track_id": "fake" },
      from: owner ? undefined : room.localParticipant,
    })),
    mic: {
      on,
      pending: state === "connected" && !on && mode() === "asking",
      problem,
      set: (next) => {
        setProblem(undefined);
        setOn(next);
      },
      failed: micFailed,
    },
    start: () => {
      if (mode() === "ringing") return;
      setTimeout(() => {
        // The server's token must have reached the call.
        if (mode() === "down" || token !== "practice-token") return setState("failed");
        if (mode() === "blocked") setProblem("Your browser is blocking the microphone. Allow it for this site, then try again.");
        else if (mode() === "asking") setTimeout(() => setOn(true), 3000);
        else setOn(true);
        setState("connected");
        setSaid([[true, "Hello, this is the owner."]]);
        setTimeout(() => setSaid((lines) => [...lines, [false, "Hi there, how many enquiries do you get in a month?"], [true, "About sixty, I think."]]), 300);
      }, 300);
    },
  };
}
