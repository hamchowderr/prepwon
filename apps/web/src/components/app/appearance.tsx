"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import {
  type Appearance,
  appearanceAttributes,
  COOKIE,
  DEFAULT_APPEARANCE,
  OLD_STORAGE_KEY,
  parseAppearance,
  serializeAppearance,
} from "@/lib/appearance";

type AppearanceContext = {
  appearance: Appearance;
  update: (change: Partial<Appearance>) => void;
  replace: (next: Appearance) => void;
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

function writeCookie(appearance: Appearance) {
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${COOKIE}=${serializeAppearance(appearance)}; path=/; max-age=31536000; SameSite=Lax${secure}`;
}

/**
 * Holds the person's look, saved in a cookie for this browser. `initial` is
 * what the server read from that cookie, so the sidebar renders right first
 * time. Leaving /app takes the attributes off <html> so the website keeps its own look.
 */
export function AppearanceProvider({ initial, children }: { initial: Appearance; children: React.ReactNode }) {
  const [appearance, setAppearance] = useState<Appearance>(initial);

  const save = useCallback((next: Appearance) => {
    setAppearance(next);
    apply(next);
    writeCookie(next);
  }, []);

  useEffect(() => {
    const old = window.localStorage.getItem(OLD_STORAGE_KEY);
    if (old !== null) {
      window.localStorage.removeItem(OLD_STORAGE_KEY);
      if (!document.cookie.split("; ").some((c) => c.startsWith(`${COOKIE}=`))) save(parseAppearance(old));
    }
    return () => {
      for (const name of Object.keys(appearanceAttributes(DEFAULT_APPEARANCE))) {
        document.documentElement.removeAttribute(name);
      }
    };
  }, [save]);

  const value: AppearanceContext = {
    appearance,
    update: (change) => save({ ...appearance, ...change }),
    replace: save,
    reset: () => save(DEFAULT_APPEARANCE),
  };
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useAppearance(): AppearanceContext {
  const value = useContext(Context);
  if (!value) throw new Error("useAppearance needs AppearanceProvider");
  return value;
}
