"use client";

import { amountsText, type DealResults, type DealStage, type OutcomeFields, STAGE_NAMES } from "@prepwon/domain";
import { useActionState, useId, useState } from "react";
import { ResultsPanel, resultLine } from "@/components/app/results-form";
import { primaryAction, secondaryAction } from "@/components/app/parts";
import { SidePanel } from "@/components/app/side-panel";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Deal } from "@/lib/server/deals";
import { cn } from "@/lib/utils";
import { type OutcomeState, recordOutcome } from "@/app/app/(main)/report/[bookingId]/actions";

const field =
  "min-h-11 rounded-pw-8 border-pw-ink3 bg-pw-surface px-3.5 text-base text-pw-ink placeholder:text-pw-ink3 focus-visible:border-pw-accent focus-visible:ring-pw-accent/30 md:text-base";

/** Shown in this order: the decided outcomes first. */
const CHOICES: DealStage[] = ["won", "lost", "open", "no_show", "not_fit"];

/** A call the other side never joined is most likely a no-show. */
const MISSED_FIRST: DealStage[] = ["no_show", ...CHOICES.filter((s) => s !== "no_show")];

const REASON_LABEL: Record<DealStage, string> = { won: "What Closed It", lost: "Why They Said No", open: "", no_show: "", not_fit: "Why They Were Not A Fit" };

const toFields = (deal: Deal | null): OutcomeFields => ({
  stage: deal?.stage ?? "",
  reason: deal?.reason ?? "",
  nextStep: deal?.nextStep ?? "",
  nextAt: deal?.nextAt ?? "",
  value: deal?.value == null ? "" : String(deal.value),
  monthly: deal?.monthly == null ? "" : String(deal.monthly),
});

/** How the call went, as a short summary. Won, lost or the next step is recorded beside the page, so the card stays as short as the ones next to it. `short` leaves the reason to the panel, for when a new email takes its room. `missed` is a call only the rep's side joined: the card suggests Didn't Show, and the rep confirms it. */
export function OutcomeForm({ bookingId, deal, results = null, short = false, missed = false, before = [] }: { bookingId: string; deal: Deal | null; results?: DealResults | null; short?: boolean; missed?: boolean; /** What has to happen on their side before the work can start. */ before?: string[] }) {
  const [open, setOpen] = useState(false);
  // Typed but not saved. Kept here, so closing the panel by mistake loses nothing.
  const [typed, setTyped] = useState<OutcomeFields | null>(null);
  const [state, action, pending] = useActionState<OutcomeState, FormData>(
    async (prev, form) => {
      const next = await recordOutcome(prev, form);
      if (next.saved) {
        setOpen(false);
        setTyped(null);
      }
      return next;
    },
    { errors: {}, saved: false, fields: toFields(deal) },
  );
  const fields = typed ?? toFields(deal);
  const change = (to: Partial<OutcomeFields>) => setTyped({ ...fields, ...to });

  return (
    <div className="flex grow flex-col gap-4 px-4 pb-5 sm:px-5">
      {deal ? (
        <Summary deal={deal} results={results} short={short} before={before} />
      ) : (
        <p className="m-0 text-sm text-pw-ink2">
          {missed ? "Only your side joined this call. If they didn't show, save that here." : "Pick how the call went, then add what decided it, the next step and what the deal is worth."}
        </p>
      )}
      {typed && !open && <p className="m-0 text-sm font-semibold text-pw-warn">This outcome is not saved yet.</p>}
      {state.saved && !typed && (
        <p role="status" className="m-0 text-sm font-semibold text-pw-good">
          Saved. It shows on the Deals screen.
        </p>
      )}
      <div className="mt-auto flex flex-wrap gap-2">
        {deal || typed ? (
          <button type="button" onClick={() => setOpen(true)} className={cn(secondaryAction, "min-h-11")}>
            {typed ? "Finish The Outcome" : "Change Outcome"}
          </button>
        ) : (
          (missed ? MISSED_FIRST : CHOICES).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => {
                change({ stage: s });
                setOpen(true);
              }}
              className={cn(missed && s === "no_show" ? primaryAction : secondaryAction, "min-h-11")}
            >
              {STAGE_NAMES[s]}
            </button>
          ))
        )}
        {results && <ResultsPanel key={JSON.stringify(results)} bookingId={bookingId} results={results} />}
      </div>
      <SidePanel title="Call Outcome" open={open} onOpenChange={setOpen}>
        <Fields bookingId={bookingId} fields={fields} errors={state.errors} change={change} action={action} pending={pending} />
      </SidePanel>
    </div>
  );
}

function Summary({ deal, results, short, before }: { deal: Deal; results: DealResults | null; short: boolean; before: string[] }) {
  const by = deal.nextAt && new Date(`${deal.nextAt}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
  const rows = [
    [REASON_LABEL[deal.stage], short ? null : deal.reason],
    ["Next Step", deal.nextStep && by ? `${deal.nextStep} (by ${by})` : (deal.nextStep ?? (by && `By ${by}`))],
    // Once results are in, they have started.
    ["Before They Can Start", (deal.stage === "won" || deal.stage === "open") && !(results && resultLine(results)) ? before.join(", ") : null],
    ["Deal Value", amountsText({ price: deal.value, monthly: deal.monthly }, "")],
    ["Results", results && resultLine(results)],
  ].filter(([, text]) => text);
  return (
    <dl className="m-0 flex flex-col gap-2 text-sm">
      {rows.map(([label, text]) => (
        <div key={label} className={cn(label === "Deal Value" && "flex flex-wrap gap-x-2")}>
          <dt className="font-bold text-pw-ink">{label}</dt>
          <dd className="m-0 line-clamp-3 break-words text-pw-ink2">{text}</dd>
        </div>
      ))}
    </dl>
  );
}

/** The rep records how the call went. A call with no deal in it asks for no amounts. */
function Fields({
  bookingId,
  fields,
  errors,
  change,
  action,
  pending,
}: {
  bookingId: string;
  fields: OutcomeFields;
  errors: OutcomeState["errors"];
  change: (to: Partial<OutcomeFields>) => void;
  action: (form: FormData) => void;
  pending: boolean;
}) {
  const id = useId();
  const stage = fields.stage;
  const err = (k: keyof OutcomeState["errors"]) =>
    errors[k] && <p className="m-0 text-sm font-semibold text-pw-warn">{errors[k]}</p>;

  return (
    <form action={action} noValidate aria-label="Call Outcome" className="flex flex-col gap-4">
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
              <input type="radio" name={`${id}-stage`} value={s} checked={stage === s} onChange={() => change({ stage: s })} className="sr-only" />
              {STAGE_NAMES[s]}
            </label>
          ))}
        </div>
        {err("stage")}
      </fieldset>

      {(stage === "won" || stage === "lost" || stage === "not_fit") && (
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-reason`} className="text-sm font-bold text-pw-ink">
            {REASON_LABEL[stage]}
          </Label>
          <textarea
            id={`${id}-reason`}
            name="reason"
            rows={3}
            value={fields.reason}
            onChange={(e) => change({ reason: e.target.value })}
            aria-invalid={errors.reason ? true : undefined}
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
          <Input id={`${id}-next`} name="nextStep" value={fields.nextStep}
            onChange={(e) => change({ nextStep: e.target.value })} aria-invalid={errors.nextStep ? true : undefined} className={field} />
          {err("nextStep")}
        </div>
      )}

      {stage && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <div className="col-span-2 flex min-w-0 sm:col-span-1 flex-col gap-1.5">
            <Label htmlFor={`${id}-at`} className="text-sm font-bold text-pw-ink">
              By
            </Label>
            <Input id={`${id}-at`} name="nextAt" type="date" value={fields.nextAt}
            onChange={(e) => change({ nextAt: e.target.value })} aria-invalid={errors.nextAt ? true : undefined} className={field} />
            {err("nextAt")}
          </div>
          {stage !== "no_show" && stage !== "not_fit" && (
            <>
              <div className="flex min-w-0 flex-col gap-1.5">
                <Label htmlFor={`${id}-value`} className="text-sm font-bold text-pw-ink">
                  Deal Value
                </Label>
                <Input id={`${id}-value`} name="value" inputMode="decimal" placeholder="4500" value={fields.value}
                onChange={(e) => change({ value: e.target.value })} aria-invalid={errors.value ? true : undefined} className={field} />
                {err("value")}
              </div>
              <div className="flex min-w-0 flex-col gap-1.5">
                <Label htmlFor={`${id}-monthly`} className="text-sm font-bold text-pw-ink">
                  Monthly Value
                </Label>
                <Input id={`${id}-monthly`} name="monthly" inputMode="decimal" placeholder="497" value={fields.monthly}
                onChange={(e) => change({ monthly: e.target.value })} aria-invalid={errors.monthly ? true : undefined} className={field} />
                {err("monthly")}
              </div>
            </>
          )}
        </div>
      )}

      <button type="submit" disabled={pending || !stage} className={cn(primaryAction, "min-h-11 self-start")}>
        {pending ? "Saving…" : "Save Outcome"}
      </button>
    </form>
  );
}
