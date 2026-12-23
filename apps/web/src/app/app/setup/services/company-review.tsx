"use client";

import Link from "next/link";
import { useCallback, useEffect, useId, useRef, useState, useTransition } from "react";
import { Panel, primaryAction, secondaryAction } from "@/components/app/parts";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { LEVER_NAMES } from "@/lib/levers";
import type { CompanyDraft } from "@/lib/server/company";
import { cn } from "@/lib/utils";
import { readWebsite, saveCompany } from "./actions";

const field = "rounded-pw-8 border-pw-line bg-pw-surface text-base text-pw-ink md:text-[0.9375rem]";

/** Reads the website when no draft waits, then lets the owner edit it and pick what they sell. */
export function CompanyReview({ waiting }: { waiting: CompanyDraft | null }) {
  const [draft, setDraft] = useState(waiting);
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);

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

  if (draft) return <DraftForm draft={draft} />;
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
          <Skip />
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
      <Skip />
    </Panel>
  );
}

function Skip() {
  return (
    <Link href="/app" className={cn(secondaryAction, "self-start")}>
      Skip For Now
    </Link>
  );
}

function DraftForm({ draft }: { draft: CompanyDraft }) {
  const id = useId();
  const [summary, setSummary] = useState(draft.summary);
  const [audience, setAudience] = useState(draft.audience);
  const [services, setServices] = useState(() => draft.services.map((s) => ({ ...s, keep: true })));
  const [error, setError] = useState<string | null>(null);
  const [saving, start] = useTransition();
  const kept = services.filter((s) => s.keep);
  const change = (i: number, patch: Partial<(typeof services)[number]>) => setServices((all) => all.map((s, n) => (n === i ? { ...s, ...patch } : s)));

  const save = () => {
    if (!summary.trim() || !audience.trim()) return setError("Say what your company does and who you sell to.");
    if (kept.some((s) => !s.name.trim() || !s.does.trim())) return setError("Give each service you keep a name and say what it does.");
    setError(null);
    start(async () => {
      const failed = await saveCompany({ summary, audience, services: kept.map(({ name, does, lever }) => ({ name, does, lever })) }).catch((e: unknown) => {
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
      <Panel className="flex flex-col gap-4 p-5 sm:p-6">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-summary`} className="text-sm font-bold text-pw-ink">
            What Your Company Does
          </Label>
          <Textarea id={`${id}-summary`} value={summary} maxLength={600} onChange={(e) => setSummary(e.target.value)} className={field} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-audience`} className="text-sm font-bold text-pw-ink">
            Who You Sell To
          </Label>
          <Textarea id={`${id}-audience`} value={audience} maxLength={300} onChange={(e) => setAudience(e.target.value)} className={cn(field, "min-h-11")} />
        </div>
      </Panel>

      <section aria-labelledby={`${id}-services`} className="flex flex-col gap-3">
        <h2 id={`${id}-services`} className="m-0 text-base font-extrabold text-pw-ink">
          Your Services
        </h2>
        {services.length === 0 ? (
          <p className="m-0 text-[0.9375rem] text-pw-ink2">Your website doesn&apos;t name any services. Add them in Playbooks after this.</p>
        ) : (
          <ul className="m-0 flex list-none flex-col gap-3 p-0">
            {services.map((s, i) => (
              <li key={i}>
                <Panel className={cn("flex items-start gap-4 p-4", !s.keep && "opacity-60")}>
                  <div className="flex min-w-0 flex-1 flex-col gap-2">
                    <Input aria-label={`Name of service ${i + 1}`} value={s.name} maxLength={100} disabled={!s.keep} onChange={(e) => change(i, { name: e.target.value })} className={cn(field, "font-semibold")} />
                    <Textarea aria-label={`What service ${i + 1} does`} value={s.does} maxLength={300} disabled={!s.keep} onChange={(e) => change(i, { does: e.target.value })} className={cn(field, "min-h-11")} />
                    <span className="text-xs text-pw-ink3">Improves: {LEVER_NAMES[s.lever]}</span>
                  </div>
                  <Switch aria-label={`Keep ${s.name || `service ${i + 1}`}`} checked={s.keep} onCheckedChange={(keep) => change(i, { keep })} className="mt-2.5" />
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
        <Skip />
      </div>
    </form>
  );
}
