"use client";

import { CONFIRM_CALL, CONFIRM_KEYS, type Confirmed, type ConfirmFields, type ConfirmKey, MAX_CONFIRM_NOTE, SAID_PERIODS } from "@prepwon/domain";
import { useState, useTransition } from "react";
import { saveConfirmed } from "@/app/app/(main)/report/[bookingId]/actions";
import { primaryAction } from "@/components/app/parts";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

const field = "rounded-pw-8 border-pw-ink3 bg-pw-surface px-3.5 text-base text-pw-ink focus-visible:border-pw-accent focus-visible:ring-pw-accent/30 md:text-base";

const toFields = (c: Confirmed): ConfirmFields => ({ ticked: c.ticked, notes: c.notes, count: c.enquiries ? String(c.enquiries.count) : "", per: c.enquiries?.per ?? "week" });

/** The short phone call before the meeting: what to ask, a tick for what was confirmed, and the answers. The rep makes the call; nothing is sent. */
export function ConfirmPlan({ bookingId, confirmed }: { bookingId: string; confirmed: Confirmed }) {
  const [typed, setTyped] = useState(() => toFields(confirmed));
  const [result, setResult] = useState<{ error: string | null } | null>(null);
  const [saving, start] = useTransition();
  const change = (to: Partial<ConfirmFields>) => {
    setTyped({ ...typed, ...to });
    setResult(null);
  };
  const answered = (k: ConfirmKey) => (k === "enquiries" ? !!typed.count.trim() : k !== "invite" && !!typed.notes[k]?.trim());

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => setResult({ error: await saveConfirmed(bookingId, typed).catch(() => "That was not saved. Try again in a moment.") }));
      }}
    >
      <p className="m-0 text-sm text-pw-ink2">Call them for ten minutes, as soon after the booking as you can. If it is not a fit, cancel the meeting on this call and keep the hour.</p>
      <ul aria-label="Confirmation Call" className="m-0 flex list-none flex-col gap-4 p-0">
        {CONFIRM_KEYS.map((k) => {
          const { name, ask } = CONFIRM_CALL[k];
          return (
            <li key={k} className="flex flex-col gap-2 border-t border-pw-line pt-4 first:border-t-0 first:pt-0">
              <label className="flex cursor-pointer items-center gap-2.5 text-sm font-bold text-pw-ink">
                <input
                  type="checkbox"
                  // An answer ticks itself.
                  checked={answered(k) || typed.ticked.includes(k)}
                  disabled={answered(k)}
                  onChange={(e) => change({ ticked: e.target.checked ? [...typed.ticked, k] : typed.ticked.filter((t) => t !== k) })}
                  className="size-4 flex-none accent-pw-accent"
                />
                {name}
              </label>
              <p className="m-0 font-serif text-lg leading-snug text-pw-ink">“{ask}”</p>
              {k === "enquiries" ? (
                <div className="flex gap-2">
                  <Input aria-label={`${name}: Count`} inputMode="numeric" value={typed.count} onChange={(e) => change({ count: e.target.value })} className={cn(field, "min-h-11 w-28")} />
                  <select aria-label={`${name}: Period`} value={typed.per} onChange={(e) => change({ per: e.target.value })} className={cn(field, "min-h-11 border")}>
                    {SAID_PERIODS.map((p) => (
                      <option key={p} value={p}>
                        a {p}
                      </option>
                    ))}
                  </select>
                </div>
              ) : k !== "invite" ? (
                <Textarea
                  aria-label={`${name}: Answer`}
                  rows={2}
                  maxLength={MAX_CONFIRM_NOTE}
                  value={typed.notes[k] ?? ""}
                  onChange={(e) => change({ notes: { ...typed.notes, [k]: e.target.value } })}
                  className={field}
                />
              ) : null}
            </li>
          );
        })}
      </ul>
      <div className="flex flex-wrap items-center gap-3 border-t border-pw-line pt-4">
        <button type="submit" disabled={saving} className={primaryAction}>
          {saving ? "Saving…" : "Save The Answers"}
        </button>
        {result && (
          <p role={result.error ? "alert" : "status"} className={cn("m-0 text-sm font-semibold", result.error ? "text-pw-warn" : "text-pw-good")}>
            {result.error ?? "Saved. These show on the live call."}
          </p>
        )}
      </div>
      <p className="m-0 text-sm text-pw-ink2">Only your team sees this. Prepwon sends nothing to the prospect.</p>
    </form>
  );
}
