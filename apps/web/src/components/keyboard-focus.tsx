"use client";

import { useEffect } from "react";

const MOVES = new Set(["Tab", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Home", "End"]);

const isTyping = (target: EventTarget | null) => target instanceof HTMLElement && target.matches("input, textarea, select, [contenteditable=true]");

/** Marks <html> while the person moves with the keyboard, so focus outlines show then and never on a click (globals.css). */
export function KeyboardFocus() {
  useEffect(() => {
    const root = document.documentElement;
    const key = (event: KeyboardEvent) => {
      // Arrows inside a field move the caret, not the focus.
      if (MOVES.has(event.key) && (event.key === "Tab" || !isTyping(event.target))) root.setAttribute("data-pw-keys", "");
    };
    const press = () => root.removeAttribute("data-pw-keys");
    window.addEventListener("keydown", key, true);
    window.addEventListener("pointerdown", press, true);
    return () => {
      window.removeEventListener("keydown", key, true);
      window.removeEventListener("pointerdown", press, true);
    };
  }, []);
  return null;
}
