"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { LocalTime } from "@/components/app/local-time";
import { primaryAction, secondaryAction } from "@/components/app/parts";
import { SidePanel } from "@/components/app/side-panel";
import type { AppCall } from "@/lib/server/calls";
import { moveCallRecording } from "./actions";

/** Moves a recording saved to the wrong call to the right one, and says what could not go with it. */
export function WrongCall({ from, calls }: { from: string; calls: AppCall[] }) {
  const router = useRouter();
  const [to, setTo] = useState("");
  const [done, setDone] = useState<{ left: string[] } | { error: string } | null>(null);
  const [moving, startMove] = useTransition();
  const moved = done && "left" in done ? done.left : null;
  const call = calls.find((c) => c.bookingId === to);
  return (
    <SidePanel
      title={moved ? "Recording Moved" : "Which Call Was This?"}
      trigger={
        <button type="button" className={secondaryAction}>
          Wrong Call?
        </button>
      }
      // This call has nothing left to show once the recording is gone, so the page waits for the rep to finish reading.
      onOpenChange={(open) => {
        if (open) setDone(null);
        else if (moved) router.refresh();
      }}
      footer={
        moved ? (
          <a href={`/app/report/${encodeURIComponent(to)}`} className={primaryAction}>
            Open The Right Call
          </a>
        ) : (
          calls.length > 0 && (
            <button type="button" className={primaryAction} disabled={!call || moving} onClick={() => startMove(async () => setDone(await moveCallRecording(from, to)))}>
              {moving ? "Moving…" : "Move Recording"}
            </button>
          )
        )
      }
    >
      {moved ? (
        <>
          <p role="status" className="m-0 text-sm text-pw-ink">
            The recording is on {call?.name} now. Its notes are being written.
          </p>
          {moved.length > 0 && (
            <div>
              <h3 className="m-0 mb-1 text-sm font-bold text-pw-ink">Left For You To Check</h3>
              <ul className="m-0 flex list-disc flex-col gap-1 pl-5 text-sm text-pw-ink2">
                {moved.map((text) => (
                  <li key={text}>{text}</li>
                ))}
              </ul>
            </div>
          )}
        </>
      ) : calls.length === 0 ? (
        <p className="m-0 text-sm text-pw-ink2">There is no other call to move this recording to.</p>
      ) : (
        <>
          <p className="m-0 text-sm text-pw-ink2">The recording and its transcript move to the call you pick, and the notes are written again there.</p>
          {done && "error" in done && (
            <p role="alert" className="m-0 text-sm font-bold text-pw-ink">
              {done.error}
            </p>
          )}
          <fieldset disabled={moving} className="m-0 flex min-w-0 flex-col gap-2 border-0 p-0">
            <legend className="sr-only">Calls</legend>
            {calls.map((c) => (
              <label key={c.bookingId} className="flex min-w-0 cursor-pointer items-center gap-3 rounded-pw-10 border border-pw-line p-3 has-checked:border-pw-accent has-checked:bg-pw-hl">
                <input type="radio" name="call" value={c.bookingId} checked={to === c.bookingId} onChange={() => setTo(c.bookingId)} className="size-4 shrink-0 accent-pw-accent dark:scheme-dark" />
                <span className="flex min-w-0 flex-col text-sm">
                  <span className="font-bold break-words text-pw-ink">{c.name}</span>
                  <span className="break-words text-pw-ink2">
                    {c.person && c.person !== c.name && `${c.person}, `}
                    <LocalTime iso={c.startsAt} />
                  </span>
                </span>
              </label>
            ))}
          </fieldset>
        </>
      )}
    </SidePanel>
  );
}
