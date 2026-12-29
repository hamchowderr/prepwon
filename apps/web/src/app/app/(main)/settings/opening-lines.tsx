"use client";

import { OPENING_KEYS, type OpeningKey, openingLines, type OwnOpening } from "@prepwon/domain";
import { useId, useState, useTransition } from "react";
import { primaryAction } from "@/components/app/parts";
import { SidePanel } from "@/components/app/side-panel";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { saveOpeningAction } from "./opening-actions";

const typedFrom = (own: OwnOpening) => Object.fromEntries(openingLines(own).map((l) => [l.key, l.line])) as Record<OpeningKey, string>;
const NAMES = Object.fromEntries(openingLines().map((l) => [l.key, l.name])) as Record<OpeningKey, string>;

/** The three lines every live call opens with, in the team's own words. Beside the page, so the settings stay on one screen. */
export function OpeningLines({ saved }: { saved: OwnOpening }) {
  const id = useId();
  const [typed, setTyped] = useState(() => typedFrom(saved));
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, start] = useTransition();

  const save = () =>
    start(async () => {
      const r = await saveOpeningAction(typed).catch(() => null);
      if (!r?.ok) return setError(r?.error ?? "That was not saved. Try again in a moment.");
      setError(null);
      setTyped(typedFrom(r.lines));
      setOpen(false);
    });

  return (
    <SidePanel
      title="Opening Lines"
      open={open}
      onOpenChange={setOpen}
      trigger={
        <button type="button" className="cursor-pointer border-0 bg-transparent p-0 text-sm font-bold text-pw-accent underline underline-offset-4">
          Opening Lines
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
            {saving ? "Saving…" : "Save The Lines"}
          </button>
        </>
      }
    >
      <p className="m-0 text-sm text-pw-ink2">Your reps see these at the start of every live call. Changes show on the next call. An empty line goes back to the standard one.</p>
      {OPENING_KEYS.map((k) => (
        <div key={k} className="grid gap-1.5">
          <Label htmlFor={`${id}-${k}`} className="text-sm font-bold text-pw-ink">
            {NAMES[k]}
          </Label>
          <Textarea
            id={`${id}-${k}`}
            rows={3}
            maxLength={300}
            value={typed[k]}
            onChange={(e) => setTyped({ ...typed, [k]: e.target.value })}
            className="rounded-pw-8 border-pw-ink3 bg-pw-surface px-3.5 text-base text-pw-ink focus-visible:border-pw-accent focus-visible:ring-pw-accent/30 md:text-base"
          />
        </div>
      ))}
    </SidePanel>
  );
}
