"use client";

import { ChevronRight } from "lucide-react";
import { useState } from "react";
import { primaryAction, secondaryAction } from "@/components/app/parts";
import { SidePanel } from "@/components/app/side-panel";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

/** One line of a list. Pressing it opens its details, with Remove for an owner: beside the page when there is much to fill in (`beside`), or right under the line. */
export function DetailsRow({
  name,
  row,
  beside = false,
  remove,
  children,
}: {
  name: string;
  row: React.ReactNode;
  beside?: boolean;
  remove?: { action: (form: FormData) => Promise<void>; field: string; id: string };
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const line = (
    <button type="button" className="flex min-h-11 w-full cursor-pointer items-center gap-2 border-0 bg-transparent px-2 py-1.5 text-left transition-colors hover:bg-pw-hl data-[state=open]:bg-pw-hl">
      {row}
      <ChevronRight className="size-4 shrink-0 text-pw-ink3" aria-hidden="true" />
    </button>
  );
  const actions = remove && (
    <div className="grid w-full grid-cols-2 gap-2">
      <form action={remove.action}>
        <input type="hidden" name={remove.field} value={remove.id} />
        <button type="submit" className={cn(secondaryAction, "w-full")} aria-label={`Remove ${name}`}>
          Remove
        </button>
      </form>
      <button type="button" className={primaryAction} onClick={() => setOpen(false)}>
        Done
      </button>
    </div>
  );
  if (beside)
    return (
      <SidePanel title={name} open={open} onOpenChange={setOpen} trigger={line} footer={actions}>
        {children}
      </SidePanel>
    );
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{line}</PopoverTrigger>
      <PopoverContent aria-label={name} align="start" collisionPadding={12} className="flex w-80 max-w-[calc(100vw-1.5rem)] flex-col gap-3 p-4">
        <p className="m-0 text-base font-extrabold text-pw-ink">{name}</p>
        {children}
        {actions}
      </PopoverContent>
    </Popover>
  );
}
