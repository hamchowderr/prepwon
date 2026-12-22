import { useAgent, useSession, useSessionMessages, useTrackToggle, type ReceivedMessage, type TrackReferenceOrPlaceholder, type UseSessionReturn } from "@livekit/components-react";
import { MediaDeviceFailure, TokenSource, Track } from "livekit-client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

/** A room to join, as the API server answers a started practice call. */
export type VoiceRoom = { serverUrl: string; token: string };

export type VoiceCall = {
  session: UseSessionReturn;
  /** `connected` once the owner has picked up; `failed` when nobody did. */
  state: "ringing" | "connected" | "ended" | "failed";
  owner: { state: ReturnType<typeof useAgent>["state"]; track?: TrackReferenceOrPlaceholder };
  /** Both sides' words, growing as they are spoken. */
  messages: ReceivedMessage[];
  mic: {
    on: boolean;
    pending: boolean;
    track?: TrackReferenceOrPlaceholder;
    /** What to tell the rep when the microphone cannot be used. */
    problem?: string;
    set: (on: boolean) => void;
    failed: (error: Error) => void;
  };
  start: () => void;
};

const MIC_PROBLEMS: Record<MediaDeviceFailure, string> = {
  [MediaDeviceFailure.PermissionDenied]: "Your browser is blocking the microphone. Allow it for this site, then try again.",
  [MediaDeviceFailure.NotFound]: "No microphone was found. Connect one, then try again.",
  [MediaDeviceFailure.DeviceInUse]: "Another app is using your microphone. Close it there, then try again.",
  [MediaDeviceFailure.Other]: "The microphone did not start. Check it in your browser's settings, then try again.",
};

export const micProblem = (error: Error): string => MIC_PROBLEMS[MediaDeviceFailure.getFailure(error) ?? MediaDeviceFailure.Other];

/** One practice call over LiveKit. Its token works for one room, so a new call is a new mount. */
export function useVoiceCall({ serverUrl, token }: VoiceRoom): VoiceCall {
  const session = useSession(useMemo(() => TokenSource.literal({ serverUrl, participantToken: token }), [serverUrl, token]));
  const agent = useAgent(session);
  const { messages } = useSessionMessages(session);
  const [problem, setProblem] = useState<string>();
  const [failed, setFailed] = useState(false);
  const [pickedUp, setPickedUp] = useState(false);
  const joined = useRef(false);

  const micFailed = useCallback((error: Error) => setProblem(micProblem(error)), []);
  const mic = useTrackToggle({ source: Track.Source.Microphone, room: session.room, onDeviceError: micFailed });

  const setMic = (on: boolean) => {
    setProblem(undefined);
    void mic.toggle(on).catch(micFailed);
  };

  const start = () => {
    // The microphone is asked for on its own, so a blocked one does not stop the call from connecting.
    session.start({ tracks: { microphone: { enabled: false } } }).catch(() => setFailed(true));
    setMic(true);
  };

  useEffect(() => {
    if (session.isConnected) joined.current = true;
  }, [session.isConnected]);
  useEffect(() => {
    if (agent.isConnected) setPickedUp(true);
  }, [agent.isConnected]);

  // An owner who never came, or whose process died, leaves an open room behind.
  const { end } = session;
  const gone = agent.state === "failed";
  useEffect(() => {
    if (gone) void end();
  }, [gone, end]);

  const over = failed || gone || (joined.current && session.connectionState === "disconnected");
  return {
    session,
    state: over ? (pickedUp ? "ended" : "failed") : pickedUp ? "connected" : "ringing",
    owner: { state: agent.state, track: agent.microphoneTrack },
    messages,
    mic: { on: mic.enabled, pending: mic.pending, track: session.local.microphoneTrack, problem, set: setMic, failed: micFailed },
    start,
  };
}
