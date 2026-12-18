"use client";

import { useRef } from "react";
import { setServicePrice } from "./actions";

/** A service's price box that saves when the owner leaves it or presses Enter. */
export function PriceField({ id, name, price }: { id: string; name: string; price: number | null }) {
  const form = useRef<HTMLFormElement>(null);
  const initial = price === null ? "" : String(price);
  return (
    <form ref={form} action={setServicePrice} className="flex items-center gap-1">
      <input type="hidden" name="service" value={id} />
      <span className="text-sm text-pw-ink3" aria-hidden="true">
        $
      </span>
      <input
        name="price"
        inputMode="decimal"
        defaultValue={initial}
        placeholder="Price"
        aria-label={`${name} price`}
        onBlur={(e) => {
          if (e.currentTarget.value.trim() !== initial) form.current?.requestSubmit();
        }}
        className="min-h-9 w-24 rounded-[8px] border border-pw-ink3 bg-pw-surface px-2 text-right text-sm text-pw-ink tabular-nums placeholder:text-pw-ink3"
      />
    </form>
  );
}
