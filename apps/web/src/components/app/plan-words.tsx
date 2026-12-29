import type { PriceCheck } from "@prepwon/domain";
import { cn } from "@/lib/utils";

/** How the plan sounded to the owner before the price, and what would make it a 10, in their words. */
export function PlanWords({ plan: { rating, missing }, className }: { plan: Pick<PriceCheck, "rating" | "missing">; className?: string }) {
  return (
    <div className={cn("flex flex-col gap-1 break-words", className)}>
      {rating && (
        <p className="m-0">
          <b className="text-pw-ink">{rating.score} out of 10</b> “{rating.quote}”
        </p>
      )}
      {missing && (
        <p className="m-0">
          <b className="text-pw-ink">To make it a 10</b> “{missing.quote}”
        </p>
      )}
    </div>
  );
}
