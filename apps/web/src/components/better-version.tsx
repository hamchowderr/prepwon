"use client";

import type { Better } from "@prepwon/domain";
import { DemoPhone } from "@/components/plan/try-it";
import { hostOf, plain } from "@/lib/source-link";
import { cn } from "@/lib/utils";

const label = "m-0 text-xs font-bold tracking-[0.08em] uppercase";

/**
 * What a customer gets today, in words read about the business, and what they
 * would get with one of the agency's services. It is marked as an example, and
 * nothing in it is sent or booked.
 */
export function BetterVersion({ better: b, heading: Heading, className }: { better: Better; heading: "h1" | "h2" | "h3"; className?: string }) {
  return (
    <section aria-label={`An example for ${b.business}`} data-testid="better" className="flex min-w-0 flex-col gap-4">
      <div>
        <p className={cn(label, "text-pw-ink2")}>Example</p>
        <Heading className="m-0 font-serif text-[2rem] leading-tight font-medium break-words text-pw-ink">What Your Customer Could Get</Heading>
      </div>
      <div className={cn("grid grid-cols-1 items-start gap-4", b.before && className)}>
        {b.before && (
          <div className="min-w-0 rounded-[14px] bg-pw-panel p-5" data-testid="better-before">
            <p className={cn(label, "text-pw-ink2")}>Today</p>
            <p className="m-0 mt-2 font-serif text-xl leading-snug break-words text-pw-ink">“{plain(b.before.quote)}”</p>
            <p className="m-0 mt-2 text-sm break-words text-pw-ink2">From {hostOf(b.before.source)}</p>
          </div>
        )}
        <div className="min-w-0 rounded-[14px] border-2 border-pw-good bg-pw-good-bg p-5" data-testid="better-after">
          <p className={cn(label, "text-pw-good")}>With {b.service}</p>
          {b.after.kind === "words" ? (
            <p className="m-0 mt-2 text-lg break-words text-pw-ink">{b.after.does}</p>
          ) : (
            <>
              <p className="m-0 mt-2 mb-4 text-pw-ink">{b.after.kind === "booking" || !b.after.replies ? "Pick a time, the way your customer would." : "Answer, the way your customer would."} Nothing is sent or booked.</p>
              {/* The phone keeps its own light look, whatever theme is around it. */}
              <div data-preview className="plan-page rounded-[14px] px-3 py-5">
                <DemoPhone demo={b.after} business={b.business} />
              </div>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
