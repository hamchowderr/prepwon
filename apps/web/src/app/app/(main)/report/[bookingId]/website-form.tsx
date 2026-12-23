"use client";

import { useActionState, useId } from "react";
import { Panel, primaryAction } from "@/components/app/parts";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { researchWebsite, type WebsiteState } from "./actions";

/** Asks for the business's website when the report has none to read, or the one it had gave nothing. */
export function WebsiteForm({ bookingId, website }: { bookingId: string; website: string }) {
  const id = useId();
  const [state, action, pending] = useActionState<WebsiteState, FormData>(researchWebsite, { error: null, website });
  return (
    <Panel className="p-4 sm:px-5">
      <form action={action} noValidate className="flex flex-wrap items-end gap-x-3 gap-y-2">
        <input type="hidden" name="bookingId" value={bookingId} />
        <div className="grid min-w-0 flex-1 basis-64 gap-1.5">
          <Label htmlFor={id} className="text-sm font-bold text-pw-ink">
            Business Website
          </Label>
          <Input
            key={state.website}
            id={id}
            name="website"
            type="url"
            inputMode="url"
            autoComplete="off"
            placeholder="ridgeroofing.com"
            defaultValue={state.website}
            aria-describedby={`${id}-note`}
            aria-invalid={state.error ? true : undefined}
            className="min-h-11 rounded-pw-8 border-pw-ink3 bg-pw-surface px-3.5 text-base text-pw-ink placeholder:text-pw-ink3 md:text-base"
          />
        </div>
        <button type="submit" disabled={pending} className={cn(primaryAction, "min-h-11")}>
          {pending ? "Starting…" : "Research This Business"}
        </button>
        <p id={`${id}-note`} role="status" className={cn("m-0 w-full text-sm", state.error ? "font-semibold text-pw-warn" : "text-pw-ink2")}>
          {state.error ?? (website ? "Nothing could be read from this website. Correct it to make the report again." : "The guest booked with a personal email. Add their website to fill in this report.")}
        </p>
      </form>
    </Panel>
  );
}
