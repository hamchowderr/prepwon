"use client";

import { useRef } from "react";
import { setServiceTerm } from "./actions";

const TERMS = {
  price: { title: "One-Time Price", label: "price", amount: true },
  monthly: { title: "Monthly Price", label: "monthly price", amount: true },
  runningNote: { title: "Running Costs", label: "running costs", amount: false },
  runningLimit: { title: "Monthly Limit", label: "running cost limit", amount: true },
};

/** One box of a service's details, saved when the owner leaves it or presses Enter. */
export function ServiceField({ id, name, term, value, placeholder }: { id: string; name: string; term: keyof typeof TERMS; value: string | number | null; placeholder?: string }) {
  const form = useRef<HTMLFormElement>(null);
  const initial = value === null ? "" : String(value);
  const { title, label, amount } = TERMS[term];
  return (
    <form ref={form} action={setServiceTerm} className="flex min-w-0 flex-col gap-1">
      <input type="hidden" name="service" value={id} />
      <span className="text-xs font-semibold text-pw-ink2" aria-hidden="true">
        {title}
      </span>
      <div className="flex items-center gap-1">
        {amount && (
          <span className="text-sm text-pw-ink3" aria-hidden="true">
            $
          </span>
        )}
        <input
          name={term}
          inputMode={amount ? "decimal" : undefined}
          maxLength={amount ? undefined : 160}
          defaultValue={initial}
          placeholder={placeholder}
          aria-label={`${name} ${label}`}
          onBlur={(e) => {
            if (e.currentTarget.value.trim() !== initial) form.current?.requestSubmit();
          }}
          className="min-h-10 w-full min-w-0 rounded-pw-8 border border-pw-ink3 bg-pw-surface px-2 text-sm text-pw-ink tabular-nums"
        />
      </div>
    </form>
  );
}
