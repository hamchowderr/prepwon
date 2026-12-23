"use client";

import { useRef, useState } from "react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

/**
 * A popup that opens when a mouse points at its trigger, or on a tap, click or
 * Enter, so phones and keyboards get it too. It stays while the mouse is on it.
 */
export function usePeek() {
  const [open, setOpen] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  /** Opened by pointing: focus stays where it was, and a click keeps it open. */
  const pointed = useRef(false);
  const soon = (next: boolean, ms: number) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      if (next) pointed.current = true;
      setOpen(next);
    }, ms);
  };
  const hover = {
    onPointerEnter: (e: React.PointerEvent) => e.pointerType === "mouse" && soon(true, 120),
    onPointerLeave: (e: React.PointerEvent) => e.pointerType === "mouse" && soon(false, 150),
  };
  return {
    open,
    pointed,
    hover,
    onOpenChange: (next: boolean) => {
      clearTimeout(timer.current);
      pointed.current = false;
      setOpen(next);
    },
  };
}

export function Peek({ label, className, trigger, children }: { label: string; className?: string; trigger: React.ReactNode; children: React.ReactNode }) {
  const { open, pointed, hover, onOpenChange } = usePeek();
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger
        {...hover}
        onClick={(e) => {
          if (open && pointed.current) e.preventDefault();
        }}
        className={cn("relative z-10 cursor-pointer border-0 bg-transparent p-0 text-left", className)}
      >
        {trigger}
      </PopoverTrigger>
      <PopoverContent
        aria-label={label}
        side="top"
        align="start"
        collisionPadding={12}
        {...hover}
        onOpenAutoFocus={(e) => pointed.current && e.preventDefault()}
        onCloseAutoFocus={(e) => pointed.current && e.preventDefault()}
        className="flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-2 p-4 text-sm text-pw-ink2"
      >
        {children}
      </PopoverContent>
    </Popover>
  );
}
