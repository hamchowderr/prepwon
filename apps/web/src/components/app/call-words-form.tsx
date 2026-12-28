"use client";

import { MAX_PASTED_CHARS, parseTranscript, speakersIn } from "@prepwon/domain";
import { FileAudio } from "lucide-react";
import { useActionState, useId, useRef, useState } from "react";
import { writeFromNotes, writeFromTranscript } from "@/app/app/(main)/report/[bookingId]/actions";
import { Panel, PanelHead, primaryAction, secondaryAction } from "@/components/app/parts";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";

const WAYS = [
  { id: "notes", label: "Type Notes" },
  { id: "transcript", label: "Paste Transcript" },
  { id: "recording", label: "Add Recording" },
] as const;

const box =
  "h-36 w-full resize-none rounded-pw-8 border border-pw-ink3 bg-pw-surface px-3.5 py-2.5 text-left text-base text-pw-ink outline-none focus-visible:border-pw-accent";
const part = "mt-0 flex grow flex-col gap-3 data-[state=inactive]:hidden";

function Problem({ text }: { text: string | null }) {
  if (!text) return null;
  return (
    <p role="alert" className="m-0 text-sm font-semibold text-pw-warn">
      {text}
    </p>
  );
}

/** For a call with no recording: the rep types what was said, pastes a transcript or adds a recording, and the notes and the page are written from it. */
export function CallWordsForm({ bookingId, typed }: { bookingId: string; typed: string | null }) {
  const id = useId();
  /** A transcript with its speakers found, waiting for the rep to say which is them. */
  const [transcript, setTranscript] = useState<string | null>(null);
  const [pasted, setPasted] = useState("");
  const [way, setWay] = useState<string>(WAYS[0].id);
  return (
    <Panel className="flex flex-col" aria-labelledby={`${id}-title`}>
      <PanelHead id={`${id}-title`} title="What Was Said On The Call" />
      {transcript ? (
        <WhichIsYou bookingId={bookingId} transcript={transcript} back={() => setTranscript(null)} />
      ) : (
        <Tabs value={way} onValueChange={setWay} className="flex grow flex-col gap-3 px-4 pb-5 sm:px-5">
          <TabsList aria-label="How To Add The Call" className="flex w-full items-stretch gap-1 rounded-pw-10 bg-pw-panel p-1 group-data-[orientation=horizontal]/tabs:h-auto">
            {WAYS.map((w) => (
              <TabsTrigger
                key={w.id}
                value={w.id}
                className="h-auto min-w-min flex-auto rounded-pw-8 px-1 py-2 text-xs leading-tight font-bold whitespace-normal text-pw-ink2 data-[state=active]:bg-pw-surface data-[state=active]:text-pw-ink data-[state=active]:shadow-none"
              >
                {w.label}
              </TabsTrigger>
            ))}
          </TabsList>
          {/* Kept on the page while another is open, so nothing typed is lost. */}
          <TabsContent value="notes" forceMount className={part}>
            <TypeNotes bookingId={bookingId} typed={typed} labelledBy={`${id}-title`} />
          </TabsContent>
          <TabsContent value="transcript" forceMount className={part}>
            <PasteTranscript text={pasted} change={setPasted} done={setTranscript} />
          </TabsContent>
          <TabsContent value="recording" forceMount className={part}>
            <AddRecording bookingId={bookingId} done={setTranscript} />
          </TabsContent>
        </Tabs>
      )}
    </Panel>
  );
}

function TypeNotes({ bookingId, typed, labelledBy }: { bookingId: string; typed: string | null; labelledBy: string }) {
  const id = useId();
  const [state, action, pending] = useActionState(writeFromNotes, { error: null, text: typed ?? "" });
  return (
    <form action={action} noValidate className="flex grow flex-col gap-3">
      <input type="hidden" name="bookingId" value={bookingId} />
      <p id={`${id}-help`} className="m-0 text-sm text-pw-ink2">
        Type what you remember: what they want, what is in the way, any numbers they gave and what you agreed.
      </p>
      <textarea name="text" maxLength={20_000} defaultValue={state.text} aria-labelledby={labelledBy} aria-describedby={`${id}-help`} aria-invalid={state.error ? true : undefined} className={box} />
      <Problem text={state.error} />
      <button type="submit" disabled={pending} className={cn(primaryAction, "mt-auto min-h-11 self-start")}>
        {pending ? "Saving…" : "Write The Notes And The Page"}
      </button>
    </form>
  );
}

function PasteTranscript({ text, change, done }: { text: string; change: (text: string) => void; done: (transcript: string) => void }) {
  const id = useId();
  const [error, setError] = useState<string | null>(null);
  const next = () => {
    if (!text.trim()) return setError("Paste the transcript first.");
    if (text.length > MAX_PASTED_CHARS) return setError(`That transcript is too long. Keep it under ${MAX_PASTED_CHARS.toLocaleString("en-US")} characters.`);
    if (speakersIn(parseTranscript(text)).length < 2) return setError("Two speakers were not found. Each turn needs a name in front, like “Dana: We miss calls.”");
    done(text);
  };
  return (
    <>
      <p id={`${id}-help`} className="m-0 text-sm text-pw-ink2">
        Paste it from your meeting or notetaker app, with the name of who spoke on each turn.
      </p>
      <textarea
        value={text}
        onChange={(e) => {
          change(e.target.value);
          setError(null);
        }}
        aria-label="Transcript"
        aria-describedby={`${id}-help`}
        aria-invalid={error ? true : undefined}
        className={box}
      />
      <Problem text={error} />
      <button type="button" onClick={next} className={cn(primaryAction, "mt-auto min-h-11 self-start")}>
        Next
      </button>
    </>
  );
}

function AddRecording({ bookingId, done }: { bookingId: string; done: (transcript: string) => void }) {
  const file = useRef<HTMLInputElement>(null);
  const [reading, setReading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const read = async (picked: File | undefined) => {
    if (!picked) return;
    setError(null);
    setReading(picked.name);
    const answer: { transcript?: string; message?: string } = await fetch(`/api/calls/${encodeURIComponent(bookingId)}/audio`, { method: "POST", body: picked })
      .then((res) => res.json())
      .catch(() => ({}));
    setReading(null);
    if (answer.transcript) done(answer.transcript);
    else setError(answer.message ?? "The recording could not be read. Try again in a moment.");
  };
  return (
    <>
      <p className="m-0 text-sm text-pw-ink2">Add an audio or video file of the call, up to 60 MB. Its length counts toward your notetaker minutes.</p>
      <div className="grid h-36 place-items-center rounded-pw-8 border border-dashed border-pw-ink3 bg-pw-surface px-4 text-center" aria-live="polite">
        {reading ? (
          <p className="m-0 min-w-0 text-sm break-words text-pw-ink">
            <b>Reading {reading}</b>
            <br />
            An hour of talk can take a few minutes. Keep this page open.
          </p>
        ) : (
          <button type="button" onClick={() => file.current?.click()} className={secondaryAction}>
            <FileAudio aria-hidden="true" className="size-4" />
            Choose A File
          </button>
        )}
      </div>
      <input
        ref={file}
        type="file"
        accept="audio/*,video/*"
        aria-label="Call Recording"
        className="sr-only"
        tabIndex={-1}
        onChange={(e) => {
          void read(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      <Problem text={error} />
    </>
  );
}

function WhichIsYou({ bookingId, transcript, back }: { bookingId: string; transcript: string; back: () => void }) {
  const [state, action, pending] = useActionState(writeFromTranscript, { error: null });
  const speakers = speakersIn(parseTranscript(transcript));
  return (
    <form action={action} noValidate className="flex grow flex-col gap-3 px-4 pb-5 sm:px-5">
      <input type="hidden" name="bookingId" value={bookingId} />
      <input type="hidden" name="transcript" value={transcript} />
      <fieldset className="m-0 min-w-0 border-0 p-0">
        <legend className="mb-2 p-0 text-sm font-bold text-pw-ink">Which Speaker Is You?</legend>
        <p className="m-0 mb-3 text-sm text-pw-ink2">Mark anyone else from your company too.</p>
        <ul className="m-0 flex max-h-56 list-none flex-col gap-2 overflow-y-auto p-0">
          {speakers.map((s) => (
            <li key={s.name}>
              <label className="flex cursor-pointer items-start gap-3 rounded-pw-8 border border-pw-line px-3 py-2.5 has-checked:border-pw-accent has-checked:bg-pw-hl">
                <input type="checkbox" name="rep" value={s.name} className="mt-1 size-4 flex-none accent-pw-accent" />
                <span className="min-w-0 text-sm">
                  <b className="block break-words text-pw-ink">{s.name}</b>
                  <span className="line-clamp-2 break-words text-pw-ink2">“{s.first}”</span>
                </span>
              </label>
            </li>
          ))}
        </ul>
      </fieldset>
      <Problem text={state.error} />
      <div className="mt-auto flex flex-wrap gap-3">
        <button type="submit" disabled={pending} className={cn(primaryAction, "min-h-11")}>
          {pending ? "Saving…" : "Write The Notes And The Page"}
        </button>
        <button type="button" onClick={back} disabled={pending} className={cn(secondaryAction, "min-h-11")}>
          Back
        </button>
      </div>
    </form>
  );
}
