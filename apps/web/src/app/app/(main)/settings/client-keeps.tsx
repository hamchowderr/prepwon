"use client";

import { KEEP_KEYS, KEEP_QUESTIONS, type KeepAnswers, type KeepKey } from "@prepwon/domain";
import { useId, useState, useTransition } from "react";
import { primaryAction } from "@/components/app/parts";
import { SidePanel } from "@/components/app/side-panel";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { saveKeepsAction } from "./keeps-actions";

/** What helps the agency answer each question fully. */
const HINTS: Record<KeepKey, string> = {
  accounts: "Say who owns the phone number, the software and the domain.",
  data: "Say what they can take with them, and how they ask for it.",
  cancel: "Say how much notice you need, and what keeps working afterwards.",
  cover: "Say who answers when you are ill or on vacation.",
};

const typedFrom = (a: KeepAnswers) => Object.fromEntries(KEEP_KEYS.map((k) => [k, a[k] ?? ""])) as Record<KeepKey, string>;

/** The four answers every client asks for, written once. Beside the page, so the settings stay on one screen. */
export function ClientKeeps({ saved }: { saved: KeepAnswers }) {
  const id = useId();
  const [answers, setAnswers] = useState(saved);
  const [typed, setTyped] = useState(() => typedFrom(saved));
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, start] = useTransition();
  const done = KEEP_KEYS.filter((k) => answers[k]).length;

  const save = () =>
    start(async () => {
      const r = await saveKeepsAction(typed).catch(() => null);
      if (!r?.ok) return setError(r?.error ?? "That was not saved. Try again in a moment.");
      setError(null);
      setAnswers(r.answers);
      setTyped(typedFrom(r.answers));
      setOpen(false);
    });

  return (
    <SidePanel
      title="What The Client Keeps"
      open={open}
      onOpenChange={setOpen}
      trigger={
        <button type="button" className="cursor-pointer border-0 bg-transparent p-0 text-sm font-bold text-pw-accent underline underline-offset-4">
          What The Client Keeps: {done} Of {KEEP_KEYS.length}
        </button>
      }
      footer={
        <>
          {error && (
            <p role="alert" className="m-0 w-full text-sm font-semibold text-pw-warn">
              {error}
            </p>
          )}
          <button type="button" disabled={saving} onClick={save} className={primaryAction}>
            {saving ? "Saving…" : "Save The Answers"}
          </button>
        </>
      }
    >
      <p className="m-0 text-sm text-pw-ink2">Follow-up pages show your answers exactly as you write them. A question you leave empty is left out. Plans already accepted keep the answers they were accepted with.</p>
      {KEEP_KEYS.map((k) => (
        <div key={k} className="grid gap-1.5">
          <Label htmlFor={`${id}-${k}`} className="text-sm font-bold text-pw-ink">
            {KEEP_QUESTIONS[k]}
          </Label>
          <Textarea
            id={`${id}-${k}`}
            rows={3}
            maxLength={600}
            aria-describedby={`${id}-${k}-hint`}
            value={typed[k]}
            onChange={(e) => setTyped({ ...typed, [k]: e.target.value })}
            className="rounded-pw-8 border-pw-ink3 bg-pw-surface px-3.5 text-base text-pw-ink focus-visible:border-pw-accent focus-visible:ring-pw-accent/30 md:text-base"
          />
          <p id={`${id}-${k}-hint`} className="m-0 text-sm text-pw-ink2">
            {HINTS[k]}
          </p>
        </div>
      ))}
    </SidePanel>
  );
}
