"use client";

import { type Trial, trialText } from "@prepwon/domain";
import { secondaryAction } from "@/components/app/parts";
import { cn } from "@/lib/utils";
import { saveTrial } from "./actions";

const box = "min-h-10 w-full min-w-0 rounded-pw-8 border border-pw-ink3 bg-pw-surface px-2 text-sm font-normal text-pw-ink";
const label = "flex min-w-0 flex-col gap-1 text-xs font-semibold text-pw-ink2";

/** A service's paid trial, saved whole. The heading says what is offered now. */
export function TrialForm({ id, name, trial }: { id: string; name: string; trial: Trial | null }) {
  return (
    <section aria-label={`${name} trial`} className="flex flex-col gap-3 rounded-pw-8 border border-pw-line p-4">
      <div>
        <h3 className="m-0 flex flex-wrap items-baseline justify-between gap-x-3 text-sm font-bold text-pw-ink">
          Paid Trial <span className="font-normal text-pw-ink2">{trial ? trialText(trial) : "Not Offered"}</span>
        </h3>
        <p className="m-0 mt-1 text-sm text-pw-ink2">The follow-up page offers it in place of the full price. You can switch it off on any page.</p>
      </div>
      {/* The saved trial fills the boxes again after each save. */}
      <form key={JSON.stringify(trial)} action={saveTrial} className="grid grid-cols-2 gap-2">
        <input type="hidden" name="service" value={id} />
        <label className={label}>
          Trial Price ($)
          <input name="price" type="number" min={0} step="any" required defaultValue={trial?.price} className={box} />
        </label>
        <label className={label}>
          Days
          <input name="days" type="number" min={1} max={365} required defaultValue={trial?.days} className={box} />
        </label>
        <label className={cn(label, "col-span-2")}>
          It Works When
          <input name="works" maxLength={200} required placeholder="It answers nine calls in ten" defaultValue={trial?.works} className={box} />
        </label>
        <label className={cn(label, "col-span-2")}>
          Afterwards
          <input name="after" maxLength={200} required placeholder="Keep it at the full price, or stop" defaultValue={trial?.after} className={box} />
        </label>
        <button type="submit" className={cn(secondaryAction, "w-full", !trial && "col-span-2")}>
          Save Trial
        </button>
        {trial && (
          <button type="submit" name="remove" value="1" formNoValidate className={cn(secondaryAction, "w-full")}>
            Stop Trial
          </button>
        )}
      </form>
    </section>
  );
}
