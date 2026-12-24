"use client";

import type { Lever } from "@prepwon/domain";
import { Check, Plus } from "lucide-react";
import { useFormStatus } from "react-dom";
import { CategoryTag } from "@/components/app/category-tag";
import { primaryAction, secondaryAction } from "@/components/app/parts";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { fillLastRow } from "@/lib/playbooks";
import { cn } from "@/lib/utils";

export type LibraryItem = { id: string; name: string; added: boolean; lever?: Lever; does?: string };

const box = "relative flex h-full min-h-11 w-full items-center gap-2 rounded-pw-8 border border-pw-line px-3 py-1 text-left sm:py-1.5";
/** On a phone a service's icon sits in the corner, so its name and tag get the box's width. */
const icon = (item: LibraryItem) => cn("size-4 shrink-0", item.does && "max-sm:absolute max-sm:top-2 max-sm:right-2");

function ItemText({ item }: { item: LibraryItem }) {
  return (
    <span className="min-w-0 flex-1 leading-tight sm:leading-snug">
      <span className="flex flex-col items-start justify-between gap-x-2 gap-y-1 text-[0.8125rem] font-semibold text-pw-ink sm:flex-row sm:text-sm sm:items-center">
        <span className={cn(item.does && "max-sm:pr-3")}>{item.name}</span>
        {item.lever && <CategoryTag of={item.lever} />}
      </span>
      {item.does && <span className="mt-0.5 hidden text-[0.8125rem] text-pw-ink2 sm:block">{item.does}</span>}
    </span>
  );
}

function AddButton({ item }: { item: LibraryItem }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      aria-label={`Add ${item.name}`}
      className={cn(box, "cursor-pointer bg-pw-panel transition-colors hover:bg-pw-hl disabled:cursor-wait disabled:opacity-60")}
    >
      <Plus className={cn(icon(item), "text-pw-ink3")} aria-hidden="true" />
      <ItemText item={item} />
    </button>
  );
}

/** A button that opens the shared list. It stays open, so several can be added in one go. */
export function AddDialog({
  label,
  title,
  description,
  items,
  action,
  primary,
}: {
  label: string;
  title: string;
  description: string;
  items: LibraryItem[];
  action: (form: FormData) => Promise<void>;
  /** The page's main next step, while its list is empty. */
  primary: boolean;
}) {
  const wide = items.some((i) => i.does);
  return (
    <Dialog>
      <DialogTrigger className={cn(primary ? primaryAction : secondaryAction, "px-3")}>
        <Plus className="size-4" aria-hidden="true" /> {label}
      </DialogTrigger>
      <DialogContent className="max-h-[calc(100dvh-1rem)] gap-3 overflow-y-auto p-4 sm:max-w-4xl sm:p-6">
        <DialogHeader className="gap-1 pr-6 text-left">
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <ul className={cn("m-0 grid list-none auto-rows-fr grid-cols-2 gap-1.5 p-0 sm:gap-2", !wide && "sm:grid-cols-4")} aria-label={title}>
          {items.map((item, i) => (
            <li key={item.id} className={wide ? undefined : fillLastRow(i, items.length)}>
              {item.added ? (
                <div className={cn(box, "bg-pw-good-bg")}>
                  <Check className={cn(icon(item), "text-pw-good")} aria-label="Added" />
                  <ItemText item={item} />
                </div>
              ) : (
                <form action={action} className="h-full">
                  <input type="hidden" name="template" value={item.id} />
                  <AddButton item={item} />
                </form>
              )}
            </li>
          ))}
        </ul>
        <DialogClose className={cn(primaryAction, "sm:justify-self-end")}>Done</DialogClose>
      </DialogContent>
    </Dialog>
  );
}
