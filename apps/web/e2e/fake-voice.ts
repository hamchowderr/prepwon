import { useRef, useState } from "react";
import type { MicIssue, UseThunderPhoneOptions, UseThunderPhoneReturn } from "@thunderphone/widget";

/**
 * Stands in for ThunderPhone's hook in browser tests (next.config.ts, PREPWON_FAKE_VOICE).
 * The page's `voice` search parameter picks how it goes: `blocked` connects with
 * the microphone blocked until it is tried again, `down` never connects, `ringing`
 * keeps ringing.
 */
export function useThunderPhone(options: UseThunderPhoneOptions): UseThunderPhoneReturn {
  const [state, setState] = useState<UseThunderPhoneReturn["state"]>("idle");
  const [isMuted, setMuted] = useState(false);
  const [micIssue, setMicIssue] = useState<MicIssue>();
  const audioLevelRef = useRef(0.4);
  return {
    state,
    connect: () => {
      const mode = new URLSearchParams(window.location.search).get("voice");
      setState("connecting");
      if (mode === "ringing") return;
      setTimeout(() => {
        // The server's code must have reached the hook.
        if (mode === "down" || options.context !== "practice-code") return setState("error");
        if (mode === "blocked") setMicIssue({ kind: "denied", message: "Your browser is blocking the microphone. Allow it for this site." });
        setState("connected");
      }, 300);
    },
    disconnect: () => setState("disconnected"),
    toggleMute: () => setMuted((m) => !m),
    isMuted,
    error: state === "error" ? "Unable to connect." : undefined,
    agentName: undefined,
    audioLevel: 0,
    audioLevelRef,
    audio: null,
    micStatus: micIssue ? "denied" : "ok",
    micMessage: micIssue?.message,
    micIssue,
    retryMic: () => setMicIssue(undefined),
  };
}
