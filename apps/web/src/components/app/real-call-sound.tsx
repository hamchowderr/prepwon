"use client";

import { Play } from "lucide-react";
import { createContext, use, useCallback, useRef, useState } from "react";
import { clock } from "@/lib/practice";
import { cn } from "@/lib/utils";
import { partAt, soundParts } from "@/lib/sound-parts";
import { CallPlayer, getSound, type Sound } from "./call-player";
import { secondaryAction } from "./parts";

const Context = createContext<{
  address: string;
  mayDelete: boolean;
  sound: Sound | "loading" | null;
  /** Which of the call's recordings is in the player. */
  part: number;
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
  const [part, setPart] = useState(0);

  const setPlayer = useCallback((element: HTMLAudioElement | null) => {
    player.current = element;
    if (!element || start.current === null) return;
    element.currentTime = start.current;
    start.current = null;
    void element.play().catch(() => {});
  }, []);

  async function playFrom(seconds: number) {
    if (!address) return;
    if (sound === "loading") return;
    let found = sound;
    if (!found) {
      setSound("loading");
      found = await getSound(address);
    }
    const to = partAt(soundParts(found), seconds);
    if (sound && to.part === part && player.current) {
      player.current.currentTime = to.at;
      return void player.current.play().catch(() => {});
    }
    // Another recording gets its own player, which starts here once it is there.
    start.current = to.at;
    setPart(to.part);
    setSound(found);
  }

  return <Context value={address ? { address, mayDelete, sound, part, playFrom, setPlayer, onDeleted: () => setSound({ state: "deleted" }) } : null}>{children}</Context>;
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
  if (sound.state === "ready") {
    const parts = soundParts(sound);
    return (
      <div className="flex flex-col items-start gap-2">
        {parts.length > 1 && (
          <div role="group" aria-label="Parts Of The Recording" className="flex flex-wrap gap-2">
            {parts.map((p, i) => (
              <button key={p.from} type="button" aria-pressed={i === call.part} onClick={() => call.playFrom(p.from)} className={cn(secondaryAction, i === call.part && "border-pw-ink")}>
                Part {i + 1} · {clock(Math.floor(p.from))}
              </button>
            ))}
          </div>
        )}
        <CallPlayer key={call.part} ref={call.setPlayer} url={parts[call.part]!.url} address={call.address} onDeleted={call.mayDelete ? call.onDeleted : undefined} stays="The notes and the review stay." />
      </div>
    );
  }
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
