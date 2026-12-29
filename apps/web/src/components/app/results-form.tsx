"use client";

import { bestResult, changeText, type DealResults, fmt, isShare, NUMBER_KEYS, NUMBER_NAMES, type NumberKey, parseResults, type ResultFields, resultSentence, typedNumber } from "@prepwon/domain";
import { useId, useState, useTransition } from "react";
import { saveResults } from "@/app/app/(main)/report/[bookingId]/actions";
import { primaryAction, secondaryAction } from "@/components/app/parts";
import { SidePanel } from "@/components/app/side-panel";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";

const field = "min-h-11 rounded-pw-8 border-pw-ink3 bg-pw-surface px-3.5 text-base text-pw-ink placeholder:text-pw-ink3 focus-visible:border-pw-accent focus-visible:ring-pw-accent/30 md:text-base";
const label = "text-sm font-bold text-pw-ink";

const day = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
/** The rep's own calendar day. */
const today = () => new Date().toLocaleDateString("en-CA", { year: "numeric", month: "2-digit", day: "2-digit" });

/** What a won client's results come to, in one line: before and after with their days, or what is missing. */
export function resultLine({ numbers }: DealResults): string {
  const n = bestResult(numbers) ?? numbers.find((x) => x.after !== null) ?? numbers[0];
  if (!n) return "No number was given on the call. Ask for one from before the work.";
  const before = `${NUMBER_NAMES[n.key]}: ${fmt(n.key, n.before)} (${day(n.beforeAt)})`;
  if (n.after === null || !n.afterAt) return `${before}. Add the number after.`;
  return `${before} to ${fmt(n.key, n.after)} (${day(n.afterAt)})${changeText(n) ? `, ${changeText(n)}` : ""}`;
}

const toFields = (r: DealResults): ResultFields => ({
  numbers: r.numbers.map((n) => ({ key: n.key, before: typedNumber(n.key, n.before), beforeAt: n.beforeAt, after: typedNumber(n.key, n.after), afterAt: n.afterAt ?? "" })),
  business: r.business,
  did: r.did,
  agreed: r.agreedOn !== null,
});

/** A won client's numbers before and after the work, and whether they agreed to share the result. */
export function ResultsPanel({ bookingId, results }: { bookingId: string; results: DealResults }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [fields, setFields] = useState(() => toFields(results));
  const [error, setError] = useState<string | null>(null);
  const [saving, start] = useTransition();

  const change = (to: Partial<ResultFields>) => setFields({ ...fields, ...to });
  const changeNumber = (key: string, to: Partial<ResultFields["numbers"][number]>) => change({ numbers: fields.numbers.map((n) => (n.key === key ? { ...n, ...to } : n)) });
  const left = NUMBER_KEYS.filter((k) => !fields.numbers.some((n) => n.key === k));
  // Worked out from what is typed, permission aside, so the rep reads what the client is asked to agree to.
  const typed = parseResults({ ...fields, agreed: false }, today());
  const best = typed.ok ? bestResult(typed.results.numbers) : null;

  const save = () =>
    start(async () => {
      const failed = await saveResults(bookingId, fields, today()).catch(() => "That was not saved. Try again in a moment.");
      setError(failed);
      if (!failed) setOpen(false);
    });

  return (
    <SidePanel
      title="Results"
      open={open}
      onOpenChange={setOpen}
      trigger={
        <button type="button" className={cn(secondaryAction, "max-sm:px-3")}>
          {results.numbers.some((n) => n.after !== null) ? "Change Results" : "Add Results"}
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
            {saving ? "Saving…" : "Save Results"}
          </button>
        </>
      }
    >
      <p className="m-0 text-sm text-pw-ink2">
        {fields.numbers.length ? "Ask the owner for the same number about a month after the work starts." : "No number was given on the call. Ask the owner for one from before the work."}
      </p>
      {fields.numbers.map((n) => {
        const key = n.key as NumberKey;
        const done = typed.ok ? typed.results.numbers.find((x) => x.key === key) : null;
        const moved = done && changeText(done);
        return (
          <fieldset key={key} className="m-0 grid grid-cols-2 gap-3 border-0 border-t border-pw-line p-0 pt-4">
            <legend className="sr-only">{NUMBER_NAMES[key]}</legend>
            <div className="col-span-2 flex items-center justify-between gap-3">
              <span className="min-w-0 text-[0.9375rem] font-bold text-pw-ink">
                {NUMBER_NAMES[key]}
                {moved && <span className="ml-2 font-semibold text-pw-ink2">{moved}</span>}
              </span>
              <button type="button" onClick={() => change({ numbers: fields.numbers.filter((x) => x.key !== key) })} aria-label={`Remove ${NUMBER_NAMES[key]}`} className={secondaryAction}>
                Remove
              </button>
            </div>
            {(["before", "after"] as const).map((when) => (
              <div key={when} className="contents">
                <div className="grid min-w-0 gap-1.5">
                  <Label htmlFor={`${id}-${key}-${when}`} className={label}>
                    {when === "before" ? "Before" : "After"}
                    {isShare(key) && " (%)"}
                  </Label>
                  <Input id={`${id}-${key}-${when}`} inputMode="decimal" value={n[when]} onChange={(e) => changeNumber(key, { [when]: e.target.value, ...(when === "after" && !n.afterAt && { afterAt: today() }) })} className={field} />
                </div>
                <div className="grid min-w-0 gap-1.5">
                  <Label htmlFor={`${id}-${key}-${when}-day`} className={label}>
                    {when === "before" ? "Day Before" : "Day After"}
                  </Label>
                  <Input id={`${id}-${key}-${when}-day`} type="date" value={when === "before" ? n.beforeAt : n.afterAt} onChange={(e) => changeNumber(key, when === "before" ? { beforeAt: e.target.value } : { afterAt: e.target.value })} className={field} />
                </div>
              </div>
            ))}
          </fieldset>
        );
      })}
      {left.length > 0 && (
        <Select value="" onValueChange={(key) => change({ numbers: [...fields.numbers, { key, before: "", beforeAt: "", after: "", afterAt: "" }] })}>
          <SelectTrigger aria-label="Add A Number" className="min-h-11 w-full rounded-pw-8 border-pw-ink3 bg-pw-surface px-3.5 text-base text-pw-ink dark:bg-pw-surface dark:hover:bg-pw-surface">
            <SelectValue placeholder="Add A Number" />
          </SelectTrigger>
          <SelectContent>
            {left.map((k) => (
              <SelectItem key={k} value={k}>
                {NUMBER_NAMES[k]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
      {(best || fields.agreed) && (
        <div className="grid gap-4 border-t border-pw-line pt-4">
          {best && (
            <p className="m-0 text-sm text-pw-ink2">
              <span className="block font-bold text-pw-ink">What Similar Businesses Would Read</span>
              {resultSentence(best)}
            </p>
          )}
          <label htmlFor={`${id}-agreed`} className="flex items-center justify-between gap-4 text-sm font-bold text-pw-ink">
            The Client Agreed To Share This
            <Switch id={`${id}-agreed`} checked={fields.agreed} onCheckedChange={(agreed) => change({ agreed })} />
          </label>
          {fields.agreed && (
            <>
              <div className="grid gap-1.5">
                <Label htmlFor={`${id}-business`} className={label}>
                  Business
                </Label>
                <Input id={`${id}-business`} maxLength={80} placeholder="The name they agreed to, or “A roofer in Ohio”" value={fields.business} onChange={(e) => change({ business: e.target.value })} className={field} />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor={`${id}-did`} className={label}>
                  What You Automated
                </Label>
                <Input id={`${id}-did`} maxLength={240} placeholder="Missed calls get a text with a booking link" value={fields.did} onChange={(e) => change({ did: e.target.value })} className={field} />
              </div>
              <p className="m-0 text-sm text-pw-ink2">It joins Past Work in Settings and shows on follow-up pages for the same industry. Switch it off to take it out.</p>
            </>
          )}
        </div>
      )}
    </SidePanel>
  );
}
