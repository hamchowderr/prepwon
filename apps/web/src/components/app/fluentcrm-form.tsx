"use client";

import { useActionState } from "react";
import { connectFluentCrm, type FluentCrmFormState } from "@/app/app/(main)/connections/actions";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { primaryAction } from "./parts";

/** Asks for the company's WordPress address and goes to its approval page. With `site`, signs in to that one again. */
export function FluentCrmForm({ site, disabled }: { site?: string; disabled: boolean }) {
  const [state, action, pending] = useActionState<FluentCrmFormState, FormData>(connectFluentCrm, { typed: "", error: null });
  return (
    <form action={action} className="flex flex-col gap-2">
      <div className="flex flex-wrap items-end gap-2">
        {site ? (
          <input type="hidden" name="site" value={site} />
        ) : (
          <div className="flex w-full flex-col gap-1.5 sm:w-72">
            <Label htmlFor="fluentcrm-site">Site Address</Label>
            <Input
              id="fluentcrm-site"
              name="site"
              inputMode="url"
              autoCapitalize="none"
              spellCheck={false}
              required
              disabled={disabled}
              placeholder="crm.yourcompany.com"
              defaultValue={state.typed}
              aria-invalid={state.error ? true : undefined}
              aria-describedby={state.error ? "fluentcrm-error" : undefined}
              className="min-h-10"
            />
          </div>
        )}
        <button type="submit" className={primaryAction} disabled={disabled || pending}>
          {site ? "Reconnect" : "Connect FluentCRM"}
        </button>
      </div>
      {state.error && (
        <p id="fluentcrm-error" role="alert" className="m-0 max-w-md text-sm font-semibold text-pw-warn">
          {state.error}
        </p>
      )}
    </form>
  );
}
