import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import type { pageOf } from "@/lib/paging";
import { cn } from "@/lib/utils";

const step = "inline-flex size-10 items-center justify-center rounded-pw-6 border border-pw-line text-pw-ink";

/** Previous and next under a list. `param` holds this list's page in the address, and `query` is what the address already has. */
export function Pager({ of, param, query, label, className }: { of: Omit<ReturnType<typeof pageOf>, "rows">; param: string; query: Record<string, string | undefined>; label: string; className?: string }) {
  if (of.pages === 1) return null;
  const to = (page: number) => {
    const next = new URLSearchParams(Object.entries(query).filter((e): e is [string, string] => typeof e[1] === "string"));
    next.set(param, String(page));
    return `?${next}`;
  };
  const arrow = (page: number, name: string, Icon: typeof ChevronLeft) =>
    page < 1 || page > of.pages ? (
      <span className={cn(step, "opacity-40")} aria-hidden="true">
        <Icon className="size-4" />
      </span>
    ) : (
      <Link href={to(page)} scroll={false} aria-label={name} className={cn(step, "transition-colors hover:bg-pw-hl")}>
        <Icon className="size-4" aria-hidden="true" />
      </Link>
    );
  return (
    <nav aria-label={`${label} Pages`} className={cn("flex items-center justify-between gap-3 border-t border-pw-line px-4 py-3 sm:px-5", className)}>
      <span className="text-sm text-pw-ink2 tabular-nums">
        {of.from} to {of.to} of {of.total}
      </span>
      <span className="flex gap-2">
        {arrow(of.page - 1, "Previous Page", ChevronLeft)}
        {arrow(of.page + 1, "Next Page", ChevronRight)}
      </span>
    </nav>
  );
}
