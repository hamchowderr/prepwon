"use client";

import { Trash2 } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { secondaryAction } from "./parts";

/** Where a call's sound stands. `recording` lasts until its file is written, a few seconds after the call. */
export type SoundState = "recording" | "ready" | "failed" | "deleted";

/** What the server answers for a call's sound. `offset`: how many seconds into the call it begins. `parts`: every recording of the call and the second it begins at, when there are several. */
export type Sound = { state: "ready"; url: string; offset: number; parts?: { url: string; from: number }[] } | { state: Exclude<SoundState, "ready"> | "unreached" };

/** Asks where a call's sound stands. */
export async function getSound(address: string): Promise<Sound> {
  const res = await fetch(address).catch(() => null);
  return res?.ok ? ((await res.json()) as Sound) : { state: "unreached" };
}

/** A call's sound, with a way to delete it for good when `onDeleted` is given. */
export function CallPlayer({ ref, url, address, onDeleted, stays }: { ref: React.Ref<HTMLAudioElement>; url: string; address: string; onDeleted?: () => void; /** What deleting leaves. */ stays: string }) {
  const [asking, ask] = useState(false);
  const [failed, setFailed] = useState(false);
  async function remove() {
    setFailed(false);
    const res = await fetch(address, { method: "DELETE" }).catch(() => null);
    if (res?.ok) onDeleted?.();
    else setFailed(true);
  }
  return (
    <div className="flex flex-col items-start gap-2">
      <div className="flex w-full flex-wrap items-center gap-2">
        {/* The words are written on the page. */}
        <audio ref={ref} src={url} controls preload="metadata" aria-label="The Call's Sound" className="h-10 w-full max-w-sm min-w-0 dark:scheme-dark" />
        {onDeleted && !asking && (
          <button type="button" onClick={() => ask(true)} className="flex min-h-10 cursor-pointer items-center gap-1.5 px-1 text-sm font-semibold text-pw-ink2 hover:text-pw-ink">
            <Trash2 className="size-4" aria-hidden="true" />
            Delete Sound
          </button>
        )}
      </div>
      {asking && (
        <div className="flex flex-wrap items-center gap-2 text-sm text-pw-ink2">
          Delete the sound for good? {stays}
          <button type="button" onClick={remove} className={cn(secondaryAction, "text-pw-warn")}>
            Delete
          </button>
          <button type="button" onClick={() => ask(false)} className={secondaryAction}>
            Keep It
          </button>
        </div>
      )}
      {failed && (
        <p className="m-0 text-sm text-pw-warn" role="alert">
          The sound was not deleted. Try again in a moment.
        </p>
      )}
    </div>
  );
}
