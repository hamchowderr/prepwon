"use client";

import { Play } from "lucide-react";
import { createContext, use, useCallback, useRef, useState } from "react";
import { clock } from "@/lib/practice";
import { CallPlayer, getSound, type Sound } from "./call-player";
import { secondaryAction } from "./parts";

const Context = createContext<{
  address: string;
  mayDelete: boolean;
  sound: Sound | "loading" | null;
  playFrom: (seconds: number) => void;
  setPlayer: (player: HTMLAudioElement | null) => void;
  onDeleted: () => void;
} | null>(null);

/** Shares one real call's recording between its player and the quotes that play from their moment. The recording is asked for on the first play. A null address is a call with no recording: nothing to play is shown. */
export function RealCallSound({ address, mayDelete, children }: { address: string | null; mayDelete: boolean; children: React.ReactNode }) {
  const player = useRef<HTMLAudioElement | null>(null);
  /** Where to start once the player is there. */
  const start = useRef<number | null>(null);
  const [sound, setSound] = useState<Sound | "loading" | null>(null);

  const setPlayer = useCallback((element: HTMLAudioElement | null) => {
    player.current = element;
    if (!element || start.current === null) return;
    element.currentTime = start.current;
    start.current = null;
    void element.play().catch(() => {});
  }, []);

  async function playFrom(seconds: number) {
    if (!address) return;
    if (player.current) {
      player.current.currentTime = seconds;
      return void player.current.play().catch(() => {});
    }
    start.current = seconds;
    if (sound === "loading") return;
    setSound("loading");
    setSound(await getSound(address));
  }

  return <Context value={address ? { address, mayDelete, sound, playFrom, setPlayer, onDeleted: () => setSound({ state: "deleted" }) } : null}>{children}</Context>;
}

/** Plays the whole call. */
export function RealCallPlayer() {
  const call = use(Context);
  if (!call) return null;
  const { sound } = call;
  if (sound === null || sound === "loading")
    return (
      <button type="button" onClick={() => call.playFrom(0)} disabled={sound === "loading"} className={secondaryAction}>
        <Play className="size-4 fill-current" aria-hidden="true" />
        {sound === "loading" ? "Getting The Recording…" : "Play The Call"}
      </button>
    );
  if (sound.state === "ready")
    return <CallPlayer ref={call.setPlayer} url={sound.url} address={call.address} onDeleted={call.mayDelete ? call.onDeleted : undefined} stays="The notes and the review stay." />;
  return (
    <p className="m-0 text-sm text-pw-ink2" role="status">
      {sound.state === "deleted" ? "The recording was deleted." : sound.state === "unreached" ? "The recording could not be loaded. Reload the page to try again." : "The recording is no longer kept."}
    </p>
  );
}

/** Plays the call from a quote's moment. Nothing when the call has no recording to play. */
export function PlayMoment({ at }: { at: number }) {
  const call = use(Context);
  if (!call || (call.sound !== null && call.sound !== "loading" && call.sound.state !== "ready")) return null;
  return (
    <button type="button" onClick={() => call.playFrom(at)} className="flex cursor-pointer items-center gap-1.5 self-start text-sm font-semibold text-pw-ink underline">
      <Play className="size-3 fill-current" aria-hidden="true" />
      Hear It · {clock(Math.floor(at))}
    </button>
  );
}
