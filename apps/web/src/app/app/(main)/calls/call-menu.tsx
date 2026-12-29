"use client";

import { CalendarX2, EllipsisVertical, Trash2 } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { RecordBy } from "@/lib/call-name";

const WAYS: { id: RecordBy; label: string }[] = [
  { id: "bot", label: "Meeting Bot" },
  { id: "computer", label: "On This Computer" },
  { id: "off", label: "Don't Record" },
];

/** How a call still coming up is recorded. `current` is null when it was to have a bot and has none. */
export interface RecordChoice {
  current: RecordBy | null;
  /** The rep has the desktop app, which is what records on a computer. */
  desktop: boolean;
  onChoose: (by: RecordBy) => void;
}

/** What can be done with a call besides opening it. A call still coming up can also be ruled out as a sales call, or recorded another way. */
export function CallMenu({ name, record, disabled, onRemove }: { name: string; record: RecordChoice | null; disabled: boolean; onRemove: (notSales: boolean) => void }) {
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
        {record && (
          <>
            <DropdownMenuLabel id="record-with">Record With</DropdownMenuLabel>
            <DropdownMenuRadioGroup aria-labelledby="record-with" value={record.current ?? ""} onValueChange={(by) => record.onChoose(by as RecordBy)}>
              {WAYS.filter((w) => w.id !== "computer" || record.desktop || record.current === "computer").map((w) => (
                <DropdownMenuRadioItem key={w.id} value={w.id}>
                  {w.label}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
            <DropdownMenuSeparator />
          </>
        )}
        {record && (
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
