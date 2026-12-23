"use client";

import { ChevronDown } from "lucide-react";
import { useState, useTransition } from "react";
import { pickReportVersion } from "@/app/app/(main)/report/[bookingId]/actions";
import { LocalTime } from "@/components/app/local-time";
import { secondaryAction } from "@/components/app/parts";
import { DropdownMenu, DropdownMenuContent, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import type { ReportVersion } from "@/lib/server/report-versions";

/** Picks which run of the report this call uses. */
export function ReportVersions({ bookingId, versions }: { bookingId: string; versions: ReportVersion[] }) {
  const [pending, start] = useTransition();
  const [failed, setFailed] = useState(false);
  const used = versions.find((v) => v.used);
  const pick = (id: string) =>
    start(async () => {
      setFailed(!(await pickReportVersion(bookingId, id)));
    });
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger disabled={pending} className={secondaryAction}>
          {pending ? "Switching…" : "Switch Report"}
          <ChevronDown className="size-4" aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuLabel>Use The Report From</DropdownMenuLabel>
          <DropdownMenuRadioGroup value={used?.id ?? ""} onValueChange={pick}>
            {versions.map((v, i) => (
              <DropdownMenuRadioItem key={v.id} value={v.id} className="min-h-10">
                <LocalTime iso={v.madeAt} />
                <span className="ml-auto pl-3 text-pw-ink3">{v.status === "incomplete" ? "Incomplete" : i === 0 ? "Newest" : ""}</span>
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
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
