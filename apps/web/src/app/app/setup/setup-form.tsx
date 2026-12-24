"use client";

import { useActionState, useEffect, useId, useState } from "react";
import { primaryAction, secondaryAction } from "@/components/app/parts";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import type { Research } from "@/lib/server/company";
import { normalizeWebsite } from "@/lib/sign-in";
import { cn } from "@/lib/utils";
import { createOrganisation, lookUpCompany, type SetupState } from "./actions";

const field =
  "rounded-pw-8 border-pw-ink3 bg-pw-surface px-3.5 text-base text-pw-ink placeholder:text-pw-ink3 focus-visible:border-pw-accent focus-visible:ring-pw-accent/30 md:text-base";
const card = "flex flex-col gap-4 rounded-pw-14 border border-pw-line bg-pw-surface p-5 sm:p-6";
const POLL_MS = 2_000;

/** "acme-roofing.com" as "Acme Roofing", for a site that could not be read. */
const nameFromSite = (website: string) =>
  website
    .split("/")[0]!
    .replace(/^www\./, "")
    .split(".")[0]!
    .split("-")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");

/** Asks for a website only when none is known, waits while it is read, then shows what was found to confirm. */
export function SetupForm({ website: known, research: first }: { website: string; research: Research | null }) {
  const [website, setWebsite] = useState(known);
  const [research, setResearch] = useState(first);
  const [changing, setChanging] = useState(!known);
  const reading = !changing && research?.status === "reading";

  useEffect(() => {
    if (!reading) return;
    let stop = false;
    const timer = setInterval(async () => {
      const next = await lookUpCompany(website, false).catch(() => null);
      if (!stop && next) setResearch(next);
    }, POLL_MS);
    return () => {
      stop = true;
      clearInterval(timer);
    };
  }, [reading, website]);

  if (changing)
    return (
      <WebsiteForm
        website={website}
        onFound={(site, found) => {
          setWebsite(site);
          setResearch(found);
          setChanging(false);
        }}
      />
    );
  if (reading)
    return (
      <div className={card} aria-busy="true">
        <p role="status" className="m-0 font-semibold text-pw-ink [overflow-wrap:anywhere]">
          Reading {website}. This can take a minute.
        </p>
        <Skeleton className="h-11 w-full" />
        <Skeleton className="h-20 w-full" />
        <Skeleton className="h-16 w-full" />
        <button type="button" className={cn(secondaryAction, "self-start")} onClick={() => setResearch({ status: "failed" })}>
          Don&apos;t Wait
        </button>
      </div>
    );
  return <ConfirmForm key={website} website={website} research={research} onChange={() => setChanging(true)} />;
}

function WebsiteForm({ website, onFound }: { website: string; onFound: (website: string, research: Research) => void }) {
  const id = useId();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const submit = async (form: FormData) => {
    const site = normalizeWebsite(String(form.get("website") ?? ""));
    if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+(\/\S*)?$/i.test(site)) return setError("Enter your company's website, like yourcompany.com.");
    setPending(true);
    onFound(site, await lookUpCompany(site, true).catch((): Research => ({ status: "failed" })));
  };
  return (
    <form
      noValidate
      aria-label="Your website"
      className={card}
      onSubmit={(e) => {
        e.preventDefault();
        void submit(new FormData(e.currentTarget));
      }}
    >
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={id} className="text-sm font-bold text-pw-ink">
          Your Company&apos;s Website
        </Label>
        <Input id={id} name="website" defaultValue={website} inputMode="url" autoComplete="url" placeholder="yourcompany.com" aria-invalid={error ? true : undefined} className={cn(field, "min-h-11")} />
        {error && <p className="m-0 text-sm font-semibold text-pw-warn">{error}</p>}
      </div>
      <button type="submit" disabled={pending} className={cn(primaryAction, "min-h-11 w-full text-base")}>
        {pending ? "Reading…" : "Read My Website"}
      </button>
    </form>
  );
}

function ConfirmForm({ website, research, onChange }: { website: string; research: Research | null; onChange: () => void }) {
  const id = useId();
  const draft = research?.status === "ready" ? research.draft : null;
  const [state, action, pending] = useActionState<SetupState, FormData>(createOrganisation, {
    errors: {},
    name: draft?.name || nameFromSite(website),
    summary: draft?.summary ?? "",
    audience: draft?.audience ?? "",
  });
  const { errors } = state;
  return (
    <form action={action} noValidate aria-label="Your company" className={card}>
      <div className="flex items-center justify-between gap-3 text-sm">
        <input type="hidden" name="website" value={website} />
        <span className="min-w-0 text-pw-ink2 [overflow-wrap:anywhere]">
          Website: <span className="font-semibold text-pw-ink">{website}</span>
        </span>
        <button type="button" aria-label="Change website" className={secondaryAction} onClick={onChange}>
          Change
        </button>
      </div>
      {errors.website && <p className="m-0 text-sm font-semibold text-pw-warn">{errors.website}</p>}
      {!draft && <p className="m-0 text-sm text-pw-ink2">We couldn&apos;t read this website yet. Check the address, or carry on with the name.</p>}
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${id}-name`} className="text-sm font-bold text-pw-ink">
          Company Name
        </Label>
        <Input id={`${id}-name`} name="name" defaultValue={state.name} autoComplete="organization" placeholder="Your company" aria-invalid={errors.name ? true : undefined} className={cn(field, "min-h-11")} />
        {errors.name && <p className="m-0 text-sm font-semibold text-pw-warn">{errors.name}</p>}
      </div>
      {draft && (
        <>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${id}-summary`} className="text-sm font-bold text-pw-ink">
              What Your Company Does
            </Label>
            <Textarea id={`${id}-summary`} name="summary" defaultValue={state.summary} maxLength={600} className={cn(field, "min-h-20")} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${id}-audience`} className="text-sm font-bold text-pw-ink">
              Who You Sell To
            </Label>
            <Textarea id={`${id}-audience`} name="audience" defaultValue={state.audience} maxLength={300} className={cn(field, "min-h-16")} />
          </div>
          {errors.about && <p className="m-0 text-sm font-semibold text-pw-warn">{errors.about}</p>}
        </>
      )}
      <button type="submit" disabled={pending} className={cn(primaryAction, "min-h-11 w-full text-base")}>
        {pending ? "Setting up…" : draft ? "Confirm And Continue" : "Continue"}
      </button>
    </form>
  );
}
