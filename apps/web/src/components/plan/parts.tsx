import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export const usd = (n: number) => n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });

/** One full-width stretch of the page. */
export function Band({ children, className, id }: { children: ReactNode; className?: string; id?: string }) {
  return (
    <section id={id} className={cn("px-5 py-10 sm:px-8 md:py-14", className)}>
      <div className="mx-auto max-w-5xl">{children}</div>
    </section>
  );
}

export function H({ children }: { children: ReactNode }) {
  return <h2 className="m-0 text-[2rem] leading-[1.08] font-bold tracking-tight text-balance md:text-[2.9rem]">{children}</h2>;
}
