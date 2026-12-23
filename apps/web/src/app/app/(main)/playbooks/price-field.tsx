"use client";

import { useRef } from "react";
import { setServicePrice } from "./actions";

const KINDS = {
  price: { placeholder: "One-Time", label: "price" },
  monthly: { placeholder: "Monthly", label: "monthly price" },
};

/** A service's one-time or monthly price box, saved when the owner leaves it or presses Enter. */
export function PriceField({ id, name, kind, amount }: { id: string; name: string; kind: keyof typeof KINDS; amount: number | null }) {
  const form = useRef<HTMLFormElement>(null);
  const initial = amount === null ? "" : String(amount);
  return (
    <form ref={form} action={setServicePrice} className="flex items-center gap-1">
      <input type="hidden" name="service" value={id} />
      <span className="text-sm text-pw-ink3" aria-hidden="true">
        $
      </span>
      <input
        name={kind}
        inputMode="decimal"
        defaultValue={initial}
        placeholder={KINDS[kind].placeholder}
        aria-label={`${name} ${KINDS[kind].label}`}
        onBlur={(e) => {
          if (e.currentTarget.value.trim() !== initial) form.current?.requestSubmit();
        }}
        className="min-h-9 w-24 rounded-pw-8 border border-pw-ink3 bg-pw-surface px-2 text-right text-sm text-pw-ink tabular-nums placeholder:text-pw-ink3"
      />
      {kind === "monthly" && (
        <span className="text-sm text-pw-ink3" aria-hidden="true">
          /mo
        </span>
      )}
    </form>
  );
}
