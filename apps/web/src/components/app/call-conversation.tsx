"use client";

import type { Line } from "@prepwon/domain";
import { LoaderCircle, Play } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { clock } from "@/lib/practice";
import { CallPlayer, getSound, type Sound, type SoundState } from "./call-player";
import { Panel, PanelHead } from "./parts";

const NO_SOUND: Record<"failed" | "deleted" | "unreached", string> = {
  failed: "The sound of this call was not saved. Its words are below.",
  deleted: "The sound of this call was deleted. Its words are below.",
  unreached: "The sound could not be loaded. Reload the page to try again.",
};

const LOOK_AGAIN_MS = 5_000;

/** Everything said on a call, with its sound above when it was kept: a line's time plays from there. A quote's link lands on its line, which is marked. */
export function CallConversation({ lines, sound: kept }: { lines: Line[]; sound: { address: string; state: SoundState } | null }) {
  const player = useRef<HTMLAudioElement>(null);
  const [sound, setSound] = useState<Sound | null>(null);
  const address = kept?.address;

  const load = useCallback(async () => {
    if (address) setSound(await getSound(address));
  }, [address]);
  useEffect(() => void load(), [load]);
  useEffect(() => {
    if (sound?.state !== "recording") return;
    const timer = setTimeout(() => void load(), LOOK_AGAIN_MS);
    return () => clearTimeout(timer);
  }, [sound, load]);

  const ready = sound?.state === "ready" ? sound : null;
  const playFrom = (at: number) => {
    if (!player.current || !ready) return;
    player.current.currentTime = Math.max(0, at - ready.offset);
    void player.current.play();
  };

  return (
    <Panel aria-labelledby="conversation-title">
      <PanelHead id="conversation-title" title="The Full Conversation" />
      {address && (
        <div className="px-4 pb-3 sm:px-5">
          {ready ? (
            <CallPlayer ref={player} url={ready.url} address={address} onDeleted={() => setSound({ state: "deleted" })} stays="The words and the review stay." />
          ) : (
            <p className="m-0 flex items-center gap-2 text-sm text-pw-ink2" role="status">
              {sound === null || sound.state === "recording" ? (
                <>
                  <LoaderCircle className="size-4 flex-none animate-spin" aria-hidden="true" />
                  Getting The Sound
                </>
              ) : (
                NO_SOUND[sound.state as keyof typeof NO_SOUND]
              )}
            </p>
          )}
        </div>
      )}
      <ol className="m-0 list-none px-2 pb-3 sm:px-3">
        {lines.map((l, i) => {
          const time = clock(Math.floor(l.at));
          return (
            <li key={i} id={`line-${i}`} className="flex scroll-mt-20 gap-3 rounded-pw-10 px-2 py-2 text-[0.9375rem] target:bg-pw-hl">
              {ready ? (
                <button type="button" onClick={() => playFrom(l.at)} aria-label={`Play From ${time}`} className="flex h-6 w-14 flex-none cursor-pointer items-center gap-1 text-xs font-bold text-pw-ink tabular-nums hover:underline">
                  <Play className="size-3 fill-current" aria-hidden="true" />
                  {time}
                </button>
              ) : (
                <span className="w-10 flex-none text-xs leading-6 text-pw-ink3 tabular-nums">{time}</span>
              )}
              <p className="m-0 min-w-0 break-words text-pw-ink2">
                <b className="text-pw-ink">{l.rep ? "You" : "Owner"}:</b> {l.text}
              </p>
            </li>
          );
        })}
      </ol>
    </Panel>
  );
}
