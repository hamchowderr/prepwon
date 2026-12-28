"use client";

import { useActionState, useId } from "react";
import { writeFromNotes } from "@/app/app/(main)/report/[bookingId]/actions";
import { Panel, PanelHead, primaryAction } from "@/components/app/parts";
import { cn } from "@/lib/utils";

/** For a call with no recording: the rep types what was said, and the notes and the page are written from it. */
export function TypedNotesForm({ bookingId, typed }: { bookingId: string; typed: string | null }) {
  const id = useId();
  const [state, action, pending] = useActionState(writeFromNotes, { error: null, text: typed ?? "" });
  return (
    <Panel className="flex flex-col" aria-labelledby={`${id}-title`}>
      <PanelHead id={`${id}-title`} title="What Was Said On The Call" />
      <form action={action} noValidate className="flex grow flex-col gap-3 px-4 pb-5 sm:px-5">
        <input type="hidden" name="bookingId" value={bookingId} />
        <p id={`${id}-help`} className="m-0 text-sm text-pw-ink2">
          There is no recording to write from. Type what you remember: what they want, what is in the way, any numbers they gave and what you agreed.
        </p>
        <textarea
          name="text"
          rows={6}
          maxLength={20_000}
          defaultValue={state.text}
          aria-labelledby={`${id}-title`}
          aria-describedby={`${id}-help`}
          aria-invalid={state.error ? true : undefined}
          className="field-sizing-content min-h-36 w-full resize-none rounded-pw-8 border border-pw-ink3 bg-pw-surface px-3.5 py-2.5 text-left text-base text-pw-ink outline-none focus-visible:border-pw-accent"
        />
        {state.error && (
          <p role="alert" className="m-0 text-sm font-semibold text-pw-warn">
            {state.error}
          </p>
        )}
        <button type="submit" disabled={pending} className={cn(primaryAction, "mt-auto min-h-11 self-start")}>
          {pending ? "Saving…" : "Write The Notes And The Page"}
        </button>
      </form>
    </Panel>
  );
}
