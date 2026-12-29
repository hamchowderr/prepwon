"use client";

import { useId, useState, useTransition } from "react";
import { primaryAction, secondaryAction } from "@/components/app/parts";
import { SidePanel } from "@/components/app/side-panel";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { changeReason } from "./actions";

/** Changes one reason, or takes it off the list. */
export function EditReason({ bookingId, who, reason }: { bookingId: string; who: string; reason: string }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState(reason);
  const [error, setError] = useState<string | null>(null);
  const [saving, start] = useTransition();

  const change = (to: string | null) =>
    start(async () => {
      const wrong = await changeReason(bookingId, to).catch(() => "That was not saved. Try again in a moment.");
      setError(wrong);
      if (!wrong) setOpen(false);
    });

  return (
    <SidePanel
      title={`Why ${who} Booked`}
      open={open}
      onOpenChange={(to) => {
        setOpen(to);
        setTyped(reason);
        setError(null);
      }}
      trigger={
        <button type="button" aria-label={`Edit why ${who} booked`} className={secondaryAction}>
          Edit
        </button>
      }
      footer={
        <>
          {error && (
            <p role="alert" className="m-0 w-full text-sm font-semibold text-pw-warn">
              {error}
            </p>
          )}
          <button type="button" disabled={saving} onClick={() => change(typed)} className={primaryAction}>
            {saving ? "Saving…" : "Save The Reason"}
          </button>
          <button type="button" disabled={saving} onClick={() => change(null)} className={secondaryAction}>
            Remove From The List
          </button>
        </>
      }
    >
      <div className="grid gap-1.5">
        <Label htmlFor={id} className="text-sm font-bold text-pw-ink">
          Their Reason
        </Label>
        <Textarea id={id} rows={5} value={typed} onChange={(e) => setTyped(e.target.value)} />
      </div>
    </SidePanel>
  );
}
