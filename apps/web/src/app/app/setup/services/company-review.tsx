"use client";

import { Pencil } from "lucide-react";
import { useCallback, useEffect, useId, useRef, useState, useTransition } from "react";
import { CategoryTag } from "@/components/app/category-tag";
import { Panel, primaryAction, secondaryAction } from "@/components/app/parts";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import type { CompanyDraft } from "@/lib/server/company";
import { cn } from "@/lib/utils";
import { Skip } from "../setup-frame";
import { readWebsite, saveCompany } from "./actions";

const field = "rounded-pw-8 border-pw-line bg-pw-surface text-base text-pw-ink md:text-[0.9375rem]";

/** Reads the website when no draft waits, then lets the owner edit it and pick what they sell. */
export function CompanyReview({ waiting, again }: { waiting: CompanyDraft | null; again: boolean }) {
  const [draft, setDraft] = useState(waiting);
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);
  const skip = <Skip to={again ? "/app/settings" : "/app/setup/industries"} />;

  const read = useCallback(async () => {
    setError(null);
    const result = await readWebsite().catch(() => ({ error: "The connection dropped. Try again." }));
    if ("draft" in result) setDraft(result.draft);
    else setError(result.error);
  }, []);

  useEffect(() => {
    if (waiting || started.current) return;
    started.current = true;
    void read();
  }, [waiting, read]);

  // What the company does was confirmed in the step before, when it was read by then.
  if (draft) return <DraftForm draft={draft} again={again} about={again || !waiting} skip={skip} />;
  if (error)
    return (
      <Panel className="flex flex-col gap-4 p-5 sm:p-6">
        <p role="alert" className="m-0 text-[0.9375rem] text-pw-ink">
          {error}
        </p>
        <div className="flex flex-wrap gap-3">
          <button type="button" className={primaryAction} onClick={() => void read()}>
            Try Again
          </button>
          {skip}
        </div>
      </Panel>
    );
  return (
    <Panel className="flex flex-col gap-5 p-5 sm:p-6" aria-busy="true">
      <p role="status" className="m-0 font-semibold text-pw-ink">
        Reading your website. This can take a minute.
      </p>
      <Skeleton className="h-20 w-full" />
      <Skeleton className="h-11 w-full" />
      {[0, 1, 2].map((i) => (
        <Skeleton key={i} className="h-16 w-full" />
      ))}
      {skip}
    </Panel>
  );
}

function DraftForm({ draft, again, about, skip }: { draft: CompanyDraft; again: boolean; about: boolean; skip: React.ReactNode }) {
  const id = useId();
  const [summary, setSummary] = useState(draft.summary);
  const [audience, setAudience] = useState(draft.audience);
  const [services, setServices] = useState(() => draft.services.map((s) => ({ ...s, keep: true, editing: false })));
  const [error, setError] = useState<string | null>(null);
  const [saving, start] = useTransition();
  const kept = services.filter((s) => s.keep);
  const change = (i: number, patch: Partial<(typeof services)[number]>) => setServices((all) => all.map((s, n) => (n === i ? { ...s, ...patch } : s)));

  const save = () => {
    if (!summary.trim() || !audience.trim()) return setError("Say what your company does and who you sell to.");
    if (kept.some((s) => !s.name.trim() || !s.does.trim())) {
      setServices((all) => all.map((s) => (s.keep && (!s.name.trim() || !s.does.trim()) ? { ...s, editing: true } : s)));
      return setError("Give each service you keep a name and say what it does.");
    }
    setError(null);
    start(async () => {
      const failed = await saveCompany({ summary, audience, services: kept.map(({ name, does, lever }) => ({ name, does, lever })) }, again ? "playbooks" : "industries").catch((e: unknown) => {
        // The redirect after a save travels as an error; only a dropped connection is ours to report.
        if (e instanceof TypeError) return "The connection dropped. Try again.";
        throw e;
      });
      if (failed) setError(failed);
    });
  };

  return (
    <form
      aria-label="What you sell"
      className="flex flex-col gap-6"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      {about && (
        <Panel className="grid gap-4 p-4 sm:grid-cols-2 sm:p-5">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${id}-summary`} className="text-sm font-bold text-pw-ink">
              What Your Company Does
            </Label>
            <Textarea id={`${id}-summary`} value={summary} maxLength={600} onChange={(e) => setSummary(e.target.value)} className={cn(field, "min-h-16 flex-1")} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${id}-audience`} className="text-sm font-bold text-pw-ink">
              Who You Sell To
            </Label>
            <Textarea id={`${id}-audience`} value={audience} maxLength={300} onChange={(e) => setAudience(e.target.value)} className={cn(field, "min-h-16 flex-1")} />
          </div>
        </Panel>
      )}

      <section aria-labelledby={`${id}-services`} className="flex flex-col gap-3">
        <h2 id={`${id}-services`} className="m-0 text-base font-extrabold text-pw-ink">
          Your Services
        </h2>
        {services.length === 0 ? (
          <p className="m-0 text-[0.9375rem] text-pw-ink2">Your website doesn&apos;t name any services. Add them in Playbooks after this.</p>
        ) : (
          <ul className="m-0 grid list-none gap-3 p-0 sm:grid-cols-2">
            {services.map((s, i) => (
              <li key={i} className="sm:last:odd:col-span-2">
                <Panel className={cn("flex h-full flex-col gap-2 p-4 transition-opacity", !s.keep && "opacity-60")}>
                  <div className="flex items-start justify-between gap-3">
                    {s.editing ? (
                      <Input aria-label={`Name of service ${i + 1}`} value={s.name} maxLength={100} disabled={!s.keep} onChange={(e) => change(i, { name: e.target.value })} className={cn(field, "font-semibold")} />
                    ) : (
                      <h3 className="m-0 text-base font-bold text-pw-ink [overflow-wrap:anywhere]">{s.name}</h3>
                    )}
                    <Switch aria-label={`Keep ${s.name || `service ${i + 1}`}`} checked={s.keep} onCheckedChange={(keep) => change(i, { keep })} className="mt-1 shrink-0" />
                  </div>
                  {s.editing ? (
                    <Textarea aria-label={`What service ${i + 1} does`} value={s.does} maxLength={300} disabled={!s.keep} onChange={(e) => change(i, { does: e.target.value })} className={cn(field, "min-h-11")} />
                  ) : (
                    <p className="m-0 text-sm text-pw-ink2 [overflow-wrap:anywhere]">{s.does}</p>
                  )}
                  <div className="mt-auto flex items-center justify-between gap-3 pt-1">
                    <CategoryTag of={s.lever} />
                    <button
                      type="button"
                      disabled={!s.keep}
                      aria-label={`${s.editing ? "Done editing" : "Edit"} ${s.name || `service ${i + 1}`}`}
                      onClick={() => change(i, { editing: !s.editing })}
                      className={cn(secondaryAction, "px-3")}
                    >
                      {!s.editing && <Pencil className="size-3.5" aria-hidden="true" />}
                      {s.editing ? "Done" : "Edit"}
                    </button>
                  </div>
                </Panel>
              </li>
            ))}
          </ul>
        )}
      </section>

      {error && (
        <p role="alert" className="m-0 text-sm font-semibold text-pw-warn">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        <button type="submit" disabled={saving} className={primaryAction}>
          {saving ? "Saving…" : kept.length ? `Save And Add ${kept.length} ${kept.length === 1 ? "Service" : "Services"}` : "Save"}
        </button>
        {skip}
      </div>
    </form>
  );
}
