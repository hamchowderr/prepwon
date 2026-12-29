"use client";

import { ChevronDown } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { primaryAction, secondaryAction } from "@/components/app/parts";
import { cn } from "@/lib/utils";

export type CardAction = {
  label: string;
  /** Opens this address in a new tab. */
  href?: string;
  onSelect?: () => unknown;
  /** Filled in, for the one thing the card waits on. */
  primary?: boolean;
  disabled?: boolean;
  /** Keeps the menu open, so what the label now says can be read. */
  stay?: boolean;
};

function ActionButton({ action: a }: { action: CardAction }) {
  const look = cn(a.primary ? primaryAction : secondaryAction, "max-sm:px-3");
  if (a.href)
    return (
      <a href={a.href} target="_blank" rel="noreferrer noopener" className={look}>
        {a.label}
      </a>
    );
  return (
    <button type="button" onClick={a.onSelect} disabled={a.disabled} className={look}>
      {a.label}
    </button>
  );
}

/** What a card can do, at its foot: the first action as a button, and never more than one button beside it. From three actions on, that one is More. */
export function CardActions({ card, actions }: { card: string; actions: CardAction[] }) {
  const [first, ...rest] = actions;
  if (!first) return null;
  return (
    <div data-slot="card-actions" className="mt-auto flex flex-wrap gap-2">
      <ActionButton action={first} />
      {rest.length === 1 && <ActionButton action={rest[0]!} />}
      {rest.length > 1 && (
        <DropdownMenu>
          <DropdownMenuTrigger aria-label={`More For ${card}`} className={cn(secondaryAction, "max-sm:px-3")}>
            More
            <ChevronDown className="size-4" aria-hidden="true" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            {rest.map((a) =>
              a.href ? (
                <DropdownMenuItem key={a.label} asChild className="min-h-9">
                  <a href={a.href} target="_blank" rel="noreferrer noopener" className="no-underline">
                    {a.label}
                  </a>
                </DropdownMenuItem>
              ) : (
                <DropdownMenuItem
                  key={a.stay ? "stay" : a.label}
                  disabled={a.disabled}
                  className="min-h-9"
                  onSelect={(e) => {
                    if (a.stay) e.preventDefault();
                    a.onSelect?.();
                  }}
                >
                  {a.label}
                </DropdownMenuItem>
              ),
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </div>
  );
}
