"use client";

import { type Charge, chargeText, type OptionKey } from "@prepwon/domain";
import { useId, useState } from "react";
import { primaryAction } from "@/components/app/parts";
import { cn } from "@/lib/utils";

/** The prospect types their name to accept the plan, then pays through the agency's own pay link when there is one. */
export function AcceptForm({ action, acceptedName, payUrl, charge = null, serviceIds, option, className }: {
  action: string;
  acceptedName: string | null;
  payUrl: string | null;
  /** What the link charges, when Prepwon made it. */
  charge?: Charge | null;
  /** The services they kept; left out, all of them. An empty list cannot be accepted. */
  serviceIds?: string[];
  /** On a page with two ways to start, the one they picked; null until they do, and then it cannot be accepted. */
  option?: OptionKey | null;
  className?: string;
}) {
  const id = useId();
  const [name, setName] = useState("");
  const [done, setDone] = useState<string | null>(acceptedName);
  const [pay, setPay] = useState({ url: payUrl, charge });
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  if (done)
    return (
      <div role="status" className={cn("flex flex-col gap-4 rounded-[14px] border-2 border-pw-good bg-pw-good-bg p-5 text-pw-ink", className)}>
        <p className="m-0">
          Accepted by {done}. {pay.url ? "Pay below to get started; we will be in touch to book the kickoff." : "We will be in touch to book the kickoff."}
        </p>
        {pay.url && !!pay.charge?.monthly && <p className="m-0 font-semibold">You pay {chargeText(pay.charge)}. The first month is due today.</p>}
        {pay.url && (
          <a href={pay.url} rel="noreferrer noopener" className={cn(primaryAction, "min-h-11 w-full text-base")}>
            Pay Now
          </a>
        )}
      </div>
    );

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return setError("Type your name to accept.");
    setPending(true);
    setError(null);
    try {
      const res = await fetch(action, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name, serviceIds, option: option ?? undefined }) });
      if (!res.ok) throw new Error(String(res.status));
      const data = (await res.json()) as { acceptedName: string | null; payUrl?: string | null; charge?: Charge | null };
      if (data.payUrl !== undefined) setPay({ url: data.payUrl, charge: data.charge ?? null });
      setDone(data.acceptedName ?? name.trim());
    } catch {
      setError("That did not go through. Try again in a moment.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate aria-label="Accept" className={cn("flex flex-col gap-3 rounded-[14px] bg-pw-surface p-5", className)}>
      <label htmlFor={`${id}-name`} className="text-sm font-bold text-pw-ink">
        Your Name
      </label>
      <input
        id={`${id}-name`}
        value={name}
        onChange={(e) => setName(e.target.value)}
        autoComplete="name"
        className="min-h-11 w-full rounded-[8px] border border-pw-ink3 bg-pw-bg px-3.5 text-base text-pw-ink outline-none focus-visible:border-pw-accent"
      />
      {error && <p className="m-0 text-sm font-semibold text-pw-warn">{error}</p>}
      <button type="submit" disabled={pending || serviceIds?.length === 0 || option === null} className={cn(primaryAction, "min-h-11 w-full text-base")}>
        {pending ? "Sending…" : "Accept The Plan"}
      </button>
    </form>
  );
}
