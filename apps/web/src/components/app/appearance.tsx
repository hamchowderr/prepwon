"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import {
  type Appearance,
  appearanceAttributes,
  DEFAULT_APPEARANCE,
  parseAppearance,
  STORAGE_KEY,
} from "@/lib/appearance";

type AppearanceContext = {
  appearance: Appearance;
  update: (change: Partial<Appearance>) => void;
  reset: () => void;
};

const Context = createContext<AppearanceContext | null>(null);

function apply(appearance: Appearance) {
  const root = document.documentElement;
  for (const [name, value] of Object.entries(appearanceAttributes(appearance))) {
    if (value === null) root.removeAttribute(name);
    else root.setAttribute(name, value);
  }
}

/**
 * Holds the person's appearance, saved in this browser. Leaving /app takes the
 * attributes off <html> so the website keeps its own look.
 */
export function AppearanceProvider({ children }: { children: React.ReactNode }) {
  const [appearance, setAppearance] = useState<Appearance>(DEFAULT_APPEARANCE);

  useEffect(() => {
    const stored = parseAppearance(window.localStorage.getItem(STORAGE_KEY));
    setAppearance(stored);
    apply(stored);
    return () => {
      for (const name of Object.keys(appearanceAttributes(DEFAULT_APPEARANCE))) {
        document.documentElement.removeAttribute(name);
      }
    };
  }, []);

  const save = useCallback((next: Appearance) => {
    setAppearance(next);
    apply(next);
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  }, []);

  const value: AppearanceContext = {
    appearance,
    update: (change) => save({ ...appearance, ...change }),
    reset: () => save(DEFAULT_APPEARANCE),
  };
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useAppearance(): AppearanceContext {
  const value = useContext(Context);
  if (!value) throw new Error("useAppearance needs AppearanceProvider");
  return value;
}
