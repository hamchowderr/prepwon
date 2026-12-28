import { Check } from "lucide-react";
import Link from "next/link";
import { secondaryAction } from "@/components/app/parts";
import { cn } from "@/lib/utils";

const STEPS = ["Company", "Services", "Industries", "Calendar"] as const;
export type SetupStep = (typeof STEPS)[number];

/** One setup step: where the owner is in the four, what this one is for, then its form. Without `step` it is that form opened alone. */
export function SetupFrame({ step, title, lede, children }: { step?: SetupStep; title: string; lede: React.ReactNode; children: React.ReactNode }) {
  const at = step ? STEPS.indexOf(step) : -1;
  return (
    <main className={cn("mx-auto flex min-h-svh w-full flex-col gap-6 px-5 py-8 sm:py-12", step === "Company" ? "max-w-[34rem]" : "max-w-[56rem]")}>
      {step && (
        <ol aria-label="Setup steps" className="m-0 grid list-none grid-cols-4 gap-2 p-0">
          {STEPS.map((name, i) => (
            <li
              key={name}
              aria-current={i === at ? "step" : undefined}
              className={cn("flex items-center gap-1 border-t-2 pt-2 text-xs font-bold sm:text-sm", i <= at ? "border-pw-accent" : "border-pw-line", i === at ? "text-pw-ink" : "text-pw-ink3")}
            >
              {name}
              {i < at && <Check className="size-3.5 text-pw-good" aria-label="done" />}
            </li>
          ))}
        </ol>
      )}
      <div className="flex flex-col gap-2">
        <h1 className="m-0 font-serif text-[2rem] leading-[1.1] font-medium text-pw-ink">{title}</h1>
        <p className="m-0 text-[0.9375rem] text-pw-ink2 [overflow-wrap:anywhere]">{lede}</p>
      </div>
      {children}
    </main>
  );
}

export function Skip({ to }: { to: string }) {
  return (
    <Link href={to} className={cn(secondaryAction, "self-start")}>
      Skip For Now
    </Link>
  );
}
