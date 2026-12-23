"use client";

import { CalendarX2, EllipsisVertical, Trash2 } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

/** What can be done with a call besides opening it. A call still coming up can also be ruled out as a sales call. */
export function CallMenu({ name, canRuleOut, disabled, onRemove }: { name: string; canRuleOut: boolean; disabled: boolean; onRemove: (notSales: boolean) => void }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        disabled={disabled}
        aria-label={`More: ${name}`}
        className="relative z-10 -mr-2 flex size-8 shrink-0 cursor-pointer items-center justify-center self-start rounded-full border-0 bg-transparent text-pw-ink3 hover:bg-pw-hl hover:text-pw-ink"
      >
        <EllipsisVertical className="size-4" aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {canRuleOut && (
          <DropdownMenuItem onSelect={() => onRemove(true)}>
            <CalendarX2 aria-hidden="true" />
            Not A Sales Call
          </DropdownMenuItem>
        )}
        <DropdownMenuItem onSelect={() => onRemove(false)}>
          <Trash2 aria-hidden="true" />
          Remove
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
