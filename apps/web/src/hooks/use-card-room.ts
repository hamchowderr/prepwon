import { type RefObject, useLayoutEffect, useState } from "react";
import type { Room } from "@/lib/call-fit";

const px = (value: string) => Number.parseFloat(value) || 0;

/**
 * The room a page's card grid has before the window would scroll. `frame` is the
 * page's outer box and `grid` the list. Undefined until measured, and null where
 * cards sit in one column (a phone), which scrolls as phones do.
 */
export function useCardRoom(frame: RefObject<HTMLElement | null>, grid: RefObject<HTMLElement | null>): Room | null | undefined {
  const [room, setRoom] = useState<Room | null>();
  // After every draw, because a search or a tab can move the grid or change its columns.
  useLayoutEffect(() => {
    const measure = () => {
      if (!frame.current || !grid.current) return;
      const columns = getComputedStyle(grid.current).gridTemplateColumns.split(" ").length;
      const root = getComputedStyle(document.documentElement);
      // The large text size grows lines more than spacing, so a unit is a fifth of a line when that is more.
      const unit = Math.max(px(root.getPropertyValue("--spacing")), (px(root.getPropertyValue("--text-sm")) * (20 / 14)) / 5) * px(root.fontSize);
      const below = px(getComputedStyle(frame.current).paddingBottom) + px(getComputedStyle(frame.current.parentElement!).marginBottom);
      const next: Room | null =
        columns === 1
          ? null
          : {
              columns,
              height: Math.floor(window.innerHeight - (grid.current.getBoundingClientRect().top + window.scrollY) - below),
              unit,
            };
      setRoom((now) => (now && next && now.columns === next.columns && now.height === next.height && now.unit === next.unit ? now : next));
    };
    measure();
    const resized = new ResizeObserver(measure);
    if (frame.current) resized.observe(frame.current);
    window.addEventListener("resize", measure);
    return () => {
      resized.disconnect();
      window.removeEventListener("resize", measure);
    };
  });
  return room;
}
