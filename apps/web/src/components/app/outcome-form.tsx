"use client";

import { type DealStage, STAGE_NAMES } from "@prepwon/domain";
import { useActionState, useId, useState } from "react";
import { primaryAction } from "@/components/app/parts";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Deal } from "@/lib/server/deals";
import { cn } from "@/lib/utils";
import { type OutcomeState, recordOutcome } from "@/app/app/(main)/report/[bookingId]/actions";

const field =
  "min-h-11 rounded-pw-8 border-pw-ink3 bg-pw-surface px-3.5 text-base text-pw-ink placeholder:text-pw-ink3 focus-visible:border-pw-accent focus-visible:ring-pw-accent/30 md:text-base";

/** Shown in this order: the decided outcomes first. */
const CHOICES: DealStage[] = ["won", "lost", "open"];

const REASON_LABEL: Record<DealStage, string> = { won: "What Closed It", lost: "Why They Said No", open: "" };

/** The rep records how the call went: won, lost, or the next step. */
export function OutcomeForm({ bookingId, deal }: { bookingId: string; deal: Deal | null }) {
  const id = useId();
  const [state, action, pending] = useActionState<OutcomeState, FormData>(recordOutcome, {
    errors: {},
    saved: false,
    fields: {
      stage: deal?.stage ?? "",
      reason: deal?.reason ?? "",
      nextStep: deal?.nextStep ?? "",
      nextAt: deal?.nextAt ?? "",
      value: deal?.value === null || deal?.value === undefined ? "" : String(deal.value),
      monthly: deal?.monthly === null || deal?.monthly === undefined ? "" : String(deal.monthly),
    },
  });
  const [stage, setStage] = useState<string>(state.fields.stage);
  const err = (k: keyof OutcomeState["errors"]) =>
    state.errors[k] && <p className="m-0 text-sm font-semibold text-pw-warn">{state.errors[k]}</p>;

  return (
    <form action={action} noValidate aria-label="Call Outcome" className="flex grow flex-col gap-4 px-4 pb-5 sm:px-5">
      <input type="hidden" name="bookingId" value={bookingId} />
      {/* The choice travels in a hidden field: React resets a form's radios after each submit. */}
      <input type="hidden" name="stage" value={stage} />
      <fieldset className="m-0 flex flex-col gap-1.5 border-0 p-0">
        <legend className="mb-1.5 p-0 text-sm font-bold text-pw-ink">How Did It Go</legend>
        <div className="flex flex-wrap gap-2">
          {CHOICES.map((s) => (
            <label
              key={s}
              className={cn(
                "flex min-h-11 cursor-pointer items-center justify-center rounded-pw-8 border px-4 text-sm font-bold whitespace-nowrap",
                stage === s ? "border-pw-accent bg-pw-hl text-pw-ink" : "border-pw-ink3 text-pw-ink2",
              )}
            >
              <input type="radio" name={`${id}-stage`} value={s} checked={stage === s} onChange={() => setStage(s)} className="sr-only" />
              {STAGE_NAMES[s]}
            </label>
          ))}
        </div>
        {err("stage")}
      </fieldset>

      {(stage === "won" || stage === "lost") && (
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-reason`} className="text-sm font-bold text-pw-ink">
            {REASON_LABEL[stage]}
          </Label>
          <textarea
            id={`${id}-reason`}
            name="reason"
            rows={3}
            defaultValue={state.fields.reason}
            aria-invalid={state.errors.reason ? true : undefined}
            className={cn(field, "w-full resize-y border py-2.5 text-left outline-none focus-visible:ring-[3px]")}
          />
          {err("reason")}
        </div>
      )}

      {stage && (
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-next`} className="text-sm font-bold text-pw-ink">
            Next Step
          </Label>
          <Input id={`${id}-next`} name="nextStep" defaultValue={state.fields.nextStep} aria-invalid={state.errors.nextStep ? true : undefined} className={field} />
          {err("nextStep")}
        </div>
      )}

      {stage && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <div className="col-span-2 flex min-w-0 sm:col-span-1 flex-col gap-1.5">
            <Label htmlFor={`${id}-at`} className="text-sm font-bold text-pw-ink">
              By
            </Label>
            <Input id={`${id}-at`} name="nextAt" type="date" defaultValue={state.fields.nextAt} aria-invalid={state.errors.nextAt ? true : undefined} className={field} />
            {err("nextAt")}
          </div>
          <div className="flex min-w-0 flex-col gap-1.5">
            <Label htmlFor={`${id}-value`} className="text-sm font-bold text-pw-ink">
              Deal Value
            </Label>
            <Input id={`${id}-value`} name="value" inputMode="decimal" placeholder="4500" defaultValue={state.fields.value} aria-invalid={state.errors.value ? true : undefined} className={field} />
            {err("value")}
          </div>
          <div className="flex min-w-0 flex-col gap-1.5">
            <Label htmlFor={`${id}-monthly`} className="text-sm font-bold text-pw-ink">
              Monthly Value
            </Label>
            <Input id={`${id}-monthly`} name="monthly" inputMode="decimal" placeholder="497" defaultValue={state.fields.monthly} aria-invalid={state.errors.monthly ? true : undefined} className={field} />
            {err("monthly")}
          </div>
        </div>
      )}

      <button type="submit" disabled={pending || !stage} className={cn(primaryAction, "mt-auto min-h-11 self-start")}>
        {pending ? "Saving…" : "Save Outcome"}
      </button>
      {state.saved && (
        <p role="status" className="m-0 text-sm font-semibold text-pw-good">
          Saved. It shows on the Deals screen.
        </p>
      )}
    </form>
  );
}
