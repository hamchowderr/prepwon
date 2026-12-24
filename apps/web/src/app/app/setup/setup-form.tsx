"use client";

import { useActionState, useId, useState } from "react";
import { primaryAction, secondaryAction } from "@/components/app/parts";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { createOrganisation, type SetupState } from "./actions";

const field =
  "min-h-11 rounded-pw-8 border-pw-ink3 bg-pw-surface px-3.5 text-base text-pw-ink placeholder:text-pw-ink3 focus-visible:border-pw-accent focus-visible:ring-pw-accent/30 md:text-base";

export function SetupForm({ name, website }: { name: string; website: string }) {
  const id = useId();
  const [state, action, pending] = useActionState<SetupState, FormData>(createOrganisation, {
    errors: {},
    name,
    website,
  });
  // A website given at sign-up is shown, not asked for again.
  const [changing, setChanging] = useState(!website);
  const known = !changing && !state.errors.website;
  return (
    <form action={action} noValidate aria-label="Your company" className="flex flex-col gap-4 rounded-pw-14 border border-pw-line bg-pw-surface p-5 sm:p-6">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${id}-name`} className="text-sm font-bold text-pw-ink">
          Company Name
        </Label>
        <Input
          id={`${id}-name`}
          name="name"
          defaultValue={state.name}
          autoComplete="organization"
          placeholder="Your company"
          aria-invalid={state.errors.name ? true : undefined}
          className={field}
        />
        {state.errors.name && <p className="m-0 text-sm font-semibold text-pw-warn">{state.errors.name}</p>}
      </div>
      {known && (
        <div className="flex items-center justify-between gap-3 text-sm">
          <input type="hidden" name="website" value={website} />
          <span className="min-w-0 text-pw-ink2 [overflow-wrap:anywhere]">
            Website: <span className="font-semibold text-pw-ink">{website}</span>
          </span>
          <button type="button" aria-label="Change website" className={secondaryAction} onClick={() => setChanging(true)}>
            Change
          </button>
        </div>
      )}
      {!known && (
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-website`} className="text-sm font-bold text-pw-ink">
            Your Company&apos;s Website
          </Label>
          <Input
            id={`${id}-website`}
            name="website"
            defaultValue={state.website}
            inputMode="url"
            autoComplete="url"
            placeholder="yourcompany.com"
            aria-invalid={state.errors.website ? true : undefined}
            className={field}
          />
          {state.errors.website && <p className="m-0 text-sm font-semibold text-pw-warn">{state.errors.website}</p>}
        </div>
      )}
      <button type="submit" disabled={pending} className={cn(primaryAction, "min-h-11 w-full text-base")}>
        {pending ? "Setting up…" : "Continue"}
      </button>
    </form>
  );
}
