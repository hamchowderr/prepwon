"use client";

import { type AuditFee as Fee, money } from "@prepwon/domain";
import { useId, useState, useTransition } from "react";
import { primaryAction, secondaryAction } from "@/components/app/parts";
import { SidePanel } from "@/components/app/side-panel";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { saveFeeAction } from "./fee-actions";

const field = "min-h-11 rounded-pw-8 border-pw-ink3 bg-pw-surface px-3.5 text-base text-pw-ink placeholder:text-pw-ink3 focus-visible:border-pw-accent focus-visible:ring-pw-accent/30 md:text-base";
const number = (s: string) => Number(s.replace(/[$,\s]/g, "") || Number.NaN);

/** The fee for a lead leak audit and the days it comes off the build. Beside the page, so the settings stay on one screen. */
export function AuditFee({ saved }: { saved: Fee | null }) {
  const id = useId();
  const [fee, setFee] = useState(saved);
  const [typed, setTyped] = useState({ amount: saved ? String(saved.amount) : "", days: saved ? String(saved.days) : "30" });
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, start] = useTransition();

  const save = (next: Fee | null) => {
    if (next && !(next.amount > 0)) return setError("Write the fee as a number, like 500.");
    if (next && !(Number.isInteger(next.days) && next.days > 0)) return setError("Write the days as a whole number, like 30.");
    start(async () => {
      const done = await saveFeeAction(next).catch(() => null);
      if (!done?.ok) return setError(done?.error ?? "That was not saved. Try again in a moment.");
      setError(null);
      setFee(done.fee);
      if (!done.fee) setTyped({ amount: "", days: "30" });
      setOpen(false);
    });
  };

  return (
    <SidePanel
      title="Audit Fee"
      open={open}
      onOpenChange={setOpen}
      trigger={
        <button type="button" className="cursor-pointer border-0 bg-transparent p-0 text-sm font-bold text-pw-accent underline underline-offset-4">
          Audit Fee: {fee ? money(fee.amount) : "None"}
        </button>
      }
      footer={
        <>
          {error && (
            <p role="alert" className="m-0 w-full text-sm font-semibold text-pw-warn">
              {error}
            </p>
          )}
          <button type="button" disabled={saving} onClick={() => save({ amount: number(typed.amount), days: number(typed.days) })} className={primaryAction}>
            {saving ? "Saving…" : "Save The Fee"}
          </button>
          {fee && (
            <button type="button" disabled={saving} onClick={() => save(null)} className={secondaryAction}>
              Charge No Fee
            </button>
          )}
        </>
      }
    >
      <p className="m-0 text-sm text-pw-ink2">The lead leak audit shows this fee, and that it comes off the build when the owner goes ahead in time. With no fee, the audit does not mention one. Audits already shared keep theirs.</p>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <Label htmlFor={`${id}-amount`} className="text-sm font-bold text-pw-ink">
            Fee
          </Label>
          <Input id={`${id}-amount`} inputMode="decimal" placeholder="$500" value={typed.amount} onChange={(e) => setTyped({ ...typed, amount: e.target.value })} className={field} />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor={`${id}-days`} className="text-sm font-bold text-pw-ink">
            Days It Comes Off The Build
          </Label>
          <Input id={`${id}-days`} inputMode="numeric" value={typed.days} onChange={(e) => setTyped({ ...typed, days: e.target.value })} className={field} />
        </div>
      </div>
    </SidePanel>
  );
}
