"use client";

import { type PastWork as Work, PLAYBOOK_TEMPLATES } from "@prepwon/domain";
import { useId, useState, useTransition } from "react";
import { primaryAction, secondaryAction } from "@/components/app/parts";
import { SidePanel } from "@/components/app/side-panel";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { savePastWorkAction } from "./past-work-actions";

const field = "min-h-11 rounded-pw-8 border-pw-ink3 bg-pw-surface px-3.5 text-base text-pw-ink placeholder:text-pw-ink3 focus-visible:border-pw-accent focus-visible:ring-pw-accent/30 md:text-base";
const EMPTY = { playbook: "", business: "", did: "", result: "", url: "" };
const FIELDS = [
  { key: "business", label: "Business", placeholder: "The name they agreed to, or “A roofer in Ohio”", max: 80 },
  { key: "did", label: "What You Automated", placeholder: "Missed calls get a text with a booking link", max: 240 },
  { key: "result", label: "The Result", placeholder: "12 more jobs booked in the first month", max: 160 },
  { key: "url", label: "Link (Optional)", placeholder: "https://", max: 500 },
] as const;

const industry = (id: string) => PLAYBOOK_TEMPLATES.find((p) => p.id === id)?.name ?? id;

/** The agency's own finished work, one example for each follow-up page in the same industry. */
export function PastWork({ saved }: { saved: Work[] }) {
  const id = useId();
  const [work, setWork] = useState(saved);
  const [typed, setTyped] = useState(EMPTY);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, start] = useTransition();

  const save = (next: Work[], added = false) =>
    start(async () => {
      const r = await savePastWorkAction(next).catch(() => null);
      if (!r?.ok) return setError(r?.error ?? "That was not saved. Try again in a moment.");
      setError(null);
      setWork(r.work);
      if (added) setTyped(EMPTY);
    });

  return (
    <SidePanel
      title="Past Work"
      open={open}
      onOpenChange={setOpen}
      trigger={
        <button type="button" className="cursor-pointer border-0 bg-transparent p-0 text-sm font-bold text-pw-accent underline underline-offset-4">
          Past Work: {work.length || "None"}
        </button>
      }
      footer={
        <>
          {error && (
            <p role="alert" className="m-0 w-full text-sm font-semibold text-pw-warn">
              {error}
            </p>
          )}
          <button type="button" disabled={saving} onClick={() => save([{ ...typed, url: typed.url.trim() || null }, ...work], true)} className={primaryAction}>
            {saving ? "Saving…" : "Add This Work"}
          </button>
        </>
      }
    >
      <p className="m-0 text-sm text-pw-ink2">A follow-up page shows your newest work in the prospect&apos;s industry, exactly as you write it here. Add only results the client agreed to share.</p>
      {work.length > 0 && (
        <ul aria-label="Your Past Work" className="m-0 flex list-none flex-col p-0">
          {work.map((w, i) => (
            <li key={`${w.playbook}-${w.business}-${w.result}`} className="flex items-start justify-between gap-4 border-t border-pw-line py-3 first:border-t-0 first:pt-0">
              <span className="min-w-0 text-sm break-words">
                <span className="block font-bold text-pw-ink">{w.business}</span>
                <span className="block text-pw-ink2">{industry(w.playbook)}</span>
                <span className="block text-pw-ink2">{w.result}</span>
              </span>
              <button type="button" disabled={saving} onClick={() => save(work.filter((_, x) => x !== i))} aria-label={`Remove ${w.business}`} className={secondaryAction}>
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="grid gap-1.5">
        <Label htmlFor={`${id}-industry`} className="text-sm font-bold text-pw-ink">
          Industry
        </Label>
        <Select value={typed.playbook} onValueChange={(playbook) => setTyped({ ...typed, playbook })}>
          <SelectTrigger id={`${id}-industry`} className="min-h-11 w-full rounded-pw-8 border-pw-ink3 bg-pw-surface px-3.5 text-base text-pw-ink dark:bg-pw-surface dark:hover:bg-pw-surface">
            <SelectValue placeholder="Pick An Industry" />
          </SelectTrigger>
          <SelectContent>
            {PLAYBOOK_TEMPLATES.map((p) => (
              <SelectItem key={p.id} value={p.id}>
                {p.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      {FIELDS.map((f) => (
        <div key={f.key} className="grid gap-1.5">
          <Label htmlFor={`${id}-${f.key}`} className="text-sm font-bold text-pw-ink">
            {f.label}
          </Label>
          <Input id={`${id}-${f.key}`} placeholder={f.placeholder} maxLength={f.max} value={typed[f.key]} onChange={(e) => setTyped({ ...typed, [f.key]: e.target.value })} className={field} />
        </div>
      ))}
    </SidePanel>
  );
}
