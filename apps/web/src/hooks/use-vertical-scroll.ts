"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePrefersReducedMotion } from "@/hooks/use-media-query";

interface UseVerticalScrollOptions {
  /** Ref to the scrollable container element */
  containerRef: React.RefObject<HTMLDivElement | null>;
  /** Height of a single row in pixels */
  rowHeight: number;
  /** Called when scroll settles — receives the number of rows scrolled */
  onNavigate: (rowsDelta: number) => void;
  /** Disable scroll handling (e.g., during drag) */
  disabled?: boolean;
}

interface UseVerticalScrollReturn {
  /** Current scroll offset in pixels (for translateY) */
  scrollOffset: number;
  /** Slide animation offset in pixels (for button/keyboard nav) */
  slideOffset: number;
  /** Whether the user is actively scrolling */
  isScrolling: boolean;
  /** Whether a snap/slide animation is in progress */
  isAnimating: boolean;
  /** Trigger a slide animation for programmatic navigation */
  triggerSlideAnimation: (rowsDelta: number) => void;
}

/** Debounce time after last wheel event before snapping */
const SCROLL_END_DEBOUNCE_MS = 150;

/** Duration of snap/slide CSS transition */
const SNAP_ANIMATION_MS = 200;

export function useVerticalScroll({
  containerRef,
  rowHeight,
  onNavigate,
  disabled,
}: UseVerticalScrollOptions): UseVerticalScrollReturn {
  const [scrollOffset, setScrollOffset] = useState(0);
  const [slideOffset, setSlideOffset] = useState(0);
  const [isScrolling, setIsScrolling] = useState(false);
  const [isAnimating, setIsAnimating] = useState(false);
  // Snaps and slides jump straight to their end instead of animating
  const prefersReducedMotion = usePrefersReducedMotion();

  const scrollEndTimer = useRef<ReturnType<typeof setTimeout>>(null);
  const accumulatedDelta = useRef(0);
  /** The animation frame that draws the latest wheel events, while one is due */
  const scrollFrame = useRef<number>(null);
  /** The snap being animated: its timer, and the offset it ends on */
  const snap = useRef<{ timer: ReturnType<typeof setTimeout>; offset: number }>(
    null,
  );
  const onNavigateRef = useRef(onNavigate);
  useEffect(() => {
    onNavigateRef.current = onNavigate;
  }, [onNavigate]);

  const snapAndNavigate = useCallback(
    (offset: number) => {
      if (rowHeight <= 0) return;

      const rowsDelta = Math.round(offset / rowHeight);

      if (prefersReducedMotion) {
        if (rowsDelta !== 0) onNavigateRef.current(-rowsDelta);
        setScrollOffset(0);
        setIsScrolling(false);
        accumulatedDelta.current = 0;
        return;
      }

      // If scroll distance < half a row, snap back
      if (rowsDelta === 0) {
        setIsAnimating(true);
        setScrollOffset(0);
        const timer = setTimeout(() => {
          snap.current = null;
          setIsAnimating(false);
          setIsScrolling(false);
        }, SNAP_ANIMATION_MS);
        snap.current = { timer, offset: 0 };
        return;
      }

      // Snap to exact row boundary then navigate
      const targetOffset = rowsDelta * rowHeight;
      setIsAnimating(true);
      setScrollOffset(targetOffset);

      const timer = setTimeout(() => {
        snap.current = null;
        onNavigateRef.current(-rowsDelta);
        setScrollOffset(0);
        setIsAnimating(false);
        setIsScrolling(false);
        accumulatedDelta.current = 0;
      }, SNAP_ANIMATION_MS);
      snap.current = { timer, offset: targetOffset };
    },
    [rowHeight, prefersReducedMotion],
  );

  // Programmatic slide animation for button/keyboard navigation
  const triggerSlideAnimation = useCallback(
    (rowsDelta: number) => {
      if (rowHeight <= 0 || isAnimating || isScrolling) return;
      if (prefersReducedMotion) return;

      const startOffset = rowsDelta * rowHeight;
      setSlideOffset(startOffset);

      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          setIsAnimating(true);
          setSlideOffset(0);
          setTimeout(() => {
            setIsAnimating(false);
          }, SNAP_ANIMATION_MS);
        });
      });
    },
    [rowHeight, isAnimating, isScrolling, prefersReducedMotion],
  );

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const cancelScrollFrame = () => {
      if (scrollFrame.current === null) return;
      cancelAnimationFrame(scrollFrame.current);
      scrollFrame.current = null;
    };

    const handleWheel = (e: WheelEvent) => {
      if (disabled) return;

      // Only handle vertical-dominant scrolls
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;

      e.preventDefault();

      // Scrolling on while the last scroll still snaps carries on from where
      // it lands. Without this the snap's end would drop the new scroll.
      if (snap.current) {
        clearTimeout(snap.current.timer);
        accumulatedDelta.current = snap.current.offset;
        snap.current = null;
        setIsAnimating(false);
      }

      // Negate deltaY: scroll down (positive deltaY) = move calendar up = navigate forward
      accumulatedDelta.current += -e.deltaY;
      // Trackpads send several wheel events a frame: draw once per frame, or
      // the calendar falls behind the fingers
      scrollFrame.current ??= requestAnimationFrame(() => {
        scrollFrame.current = null;
        setIsScrolling(true);
        setScrollOffset(accumulatedDelta.current);
      });

      // Reset debounce timer
      if (scrollEndTimer.current) {
        clearTimeout(scrollEndTimer.current);
      }

      scrollEndTimer.current = setTimeout(() => {
        cancelScrollFrame();
        snapAndNavigate(accumulatedDelta.current);
        accumulatedDelta.current = 0;
      }, SCROLL_END_DEBOUNCE_MS);
    };

    container.addEventListener("wheel", handleWheel, { passive: false });

    return () => {
      container.removeEventListener("wheel", handleWheel);
      cancelScrollFrame();
      if (scrollEndTimer.current) {
        clearTimeout(scrollEndTimer.current);
      }
    };
  }, [containerRef, snapAndNavigate, disabled]);

  return {
    scrollOffset,
    slideOffset,
    isScrolling,
    isAnimating,
    triggerSlideAnimation,
  };
}
