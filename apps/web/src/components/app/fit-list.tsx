"use client";

import { Children, useLayoutEffect, useRef, useState } from "react";
import { SidePanel } from "@/components/app/side-panel";
import { cn } from "@/lib/utils";

const moreButton = "cursor-pointer rounded-pw-6 border-0 bg-transparent p-0 text-xs font-bold whitespace-nowrap text-pw-accent underline underline-offset-2";

/**
 * A section that shows as many of its items as its height has room for, never half of one, and opens
 * the rest in a side panel. `max` holds it to a few. With `newest` the last items stay in view and the first ones go.
 * Without a height of its own (a phone) it shows them all.
 */
export function FitList({
  heading,
  title,
  more,
  full,
  newest = false,
  max = Infinity,
  always = false,
  className,
  listClassName,
  children,
  ...list
}: {
  heading?: React.ReactNode;
  /** The side panel's title. */
  title: string;
  /** What the button that opens the panel says. It shows once an item does not fit. */
  more: string;
  /** What the panel shows, when it says more than the page does. */
  full?: React.ReactNode;
  newest?: boolean;
  /** Show no more than this many, whatever the room. */
  max?: number;
  /** Show the button even when every item fits, because the panel says more. */
  always?: boolean;
  className?: string;
  listClassName?: string;
  children: React.ReactNode;
} & Omit<React.ComponentProps<"div">, "title" | "children" | "className">) {
  const ref = useRef<HTMLDivElement>(null);
  const [hidden, setHidden] = useState(false);
  const items = Children.toArray(children);

  useLayoutEffect(() => {
    const el = ref.current!;
    const all = [...el.children] as HTMLElement[];
    const measure = () => {
      for (const item of all) item.style.display = "";
      if (newest) el.style.justifyContent = "flex-end";
      const box = el.getBoundingClientRect();
      const cut = all.filter((item, i) => {
        const r = item.getBoundingClientRect();
        // The newest line stays even when it is taller than its room.
        return newest ? i < all.length - 1 && r.top < box.top + 4 : i >= max || r.bottom > box.bottom + 1;
      });
      // Taken out of the layout, so the room no whole item could use goes to what is left.
      for (const item of cut) item.style.display = "none";
      // With room for every line, they start at the top.
      if (newest && !cut.length) el.style.justifyContent = "";
      setHidden(cut.length > 0);
    };
    measure();
    const seen = new ResizeObserver(measure);
    for (const part of [el, el.closest("main")!, ...all]) seen.observe(part);
    return () => seen.disconnect();
  });

  return (
    <section className={cn("flex min-h-0 flex-col", className)}>
      <div className="flex flex-none items-baseline justify-between gap-3 py-2 text-pw-ink2 empty:hidden">
        {heading}
        {(hidden || always) && (
          <SidePanel title={title} trigger={<button type="button" className={cn(moreButton, "ml-auto")}>{more}</button>}>
            {full ?? items}
          </SidePanel>
        )}
      </div>
      <div ref={ref} className={cn("min-h-0 overflow-hidden", newest && "flex flex-col", listClassName)} {...list}>
        {items}
      </div>
    </section>
  );
}
