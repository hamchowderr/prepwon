"use client";

import { ChevronDown, Ellipsis, Mic, RotateCw } from "lucide-react";
import Link from "next/link";
import { useRef, useState, useTransition } from "react";
import { pickReportVersion, runReportAgain } from "@/app/app/(main)/report/[bookingId]/actions";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { ReportVersion } from "@/lib/server/report-versions";
import { cn } from "@/lib/utils";
import { LocalTime } from "./local-time";
import { secondaryAction } from "./parts";

export type PastPractice = { id: string; href: string; startedAt: string; who: string | null; result: string };

/** What a report's page is asked for now and then, behind one button. Nothing shows when there is nothing to offer. */
export function ReportMenu({ bookingId, canRerun, versions, practiced, more }: { bookingId: string; canRerun: boolean; versions: ReportVersion[]; practiced: PastPractice[]; more: boolean }) {
  const rerun = useRef<HTMLFormElement>(null);
  const [switching, start] = useTransition();
  const [failed, setFailed] = useState(false);
  const pick = (id: string) =>
    start(async () => {
      setFailed(!(await pickReportVersion(bookingId, id)));
    });
  if (!canRerun && practiced.length === 0) return null;
  return (
    <>
      {canRerun && (
        <form ref={rerun} action={runReportAgain} hidden>
          <input type="hidden" name="bookingId" value={bookingId} />
        </form>
      )}
      <DropdownMenu>
        <DropdownMenuTrigger disabled={switching} aria-busy={switching} className={cn(secondaryAction, "max-sm:px-2.5")}>
          <span className="max-sm:sr-only">More</span>
          <ChevronDown className="size-4 max-sm:hidden" aria-hidden="true" />
          <Ellipsis className="size-4 sm:hidden" aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="max-w-[calc(100vw-2rem)]">
          {canRerun && (
            <DropdownMenuItem className="min-h-9" onSelect={() => rerun.current?.requestSubmit()}>
              <RotateCw aria-hidden="true" />
              Run Report Again
            </DropdownMenuItem>
          )}
          {versions.length > 0 && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuLabel className="text-xs text-pw-ink2">Use The Report From</DropdownMenuLabel>
              <DropdownMenuRadioGroup aria-label="Use The Report From" value={versions.find((v) => v.used)?.id ?? ""} onValueChange={pick}>
                {versions.map((v, i) => (
                  <DropdownMenuRadioItem key={v.id} value={v.id} className="min-h-9">
                    <LocalTime iso={v.madeAt} />
                    <span className="ml-auto pl-3 text-xs text-pw-ink2">{v.status === "incomplete" ? "Incomplete" : i === 0 ? "Newest" : ""}</span>
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </>
          )}
          {canRerun && practiced.length > 0 && <DropdownMenuSeparator />}
          {practiced.length > 0 && (
            <DropdownMenuGroup aria-label="Past Practice Calls">
              <DropdownMenuLabel className="text-xs text-pw-ink2">Past Practice Calls</DropdownMenuLabel>
              {practiced.map((c) => (
                <DropdownMenuItem key={c.id} asChild className="min-h-9">
                  <Link href={c.href} className="no-underline">
                    <Mic aria-hidden="true" />
                    <span>
                      <LocalTime iso={c.startedAt} weekday={false} />
                      {c.who && <> · {c.who}</>}
                      <span className="block text-xs text-pw-ink2">{c.result}</span>
                    </span>
                  </Link>
                </DropdownMenuItem>
              ))}
              {more && (
                <DropdownMenuItem asChild className="min-h-9 font-semibold">
                  <Link href="/app/practice?calls=1" className="no-underline">
                    All Practice Calls
                  </Link>
                </DropdownMenuItem>
              )}
            </DropdownMenuGroup>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      {failed && (
        <p role="alert" className="m-0 w-full text-sm font-semibold text-pw-warn">
          The report could not be switched. Try again in a moment.
        </p>
      )}
    </>
  );
}
