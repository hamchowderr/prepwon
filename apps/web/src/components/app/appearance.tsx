"use client";

import { createContext, useCallback, useContext, useLayoutEffect, useState } from "react";
import {
  type Appearance,
  COOKIE,
  DEFAULT_APPEARANCE,
  LOOK_ATTRIBUTES,
  LOOK_VARS,
  look,
  OLD_STORAGE_KEY,
  parseAppearance,
  serializeAppearance,
} from "@/lib/appearance";

type AppearanceContext = {
  appearance: Appearance;
  update: (change: Partial<Appearance>) => void;
  replace: (next: Appearance) => void;
  reset: () => void;
  /** Whether the Customize panel is open; the header and the user menu both open it. */
  customizing: boolean;
  setCustomizing: (open: boolean) => void;
};

const Context = createContext<AppearanceContext | null>(null);

/** The same attributes and variables the pre-paint script sets, now for a changed look. */
function apply(appearance: Appearance) {
  const root = document.documentElement;
  const { attributes, vars } = look(appearance);
  for (const [name, value] of Object.entries(attributes)) {
    if (value === null) root.removeAttribute(name);
    else root.setAttribute(name, value);
  }
  for (const name of LOOK_VARS) {
    const value = vars[name];
    if (value === undefined) root.style.removeProperty(name);
    else root.style.setProperty(name, value);
  }
}

function writeCookie(appearance: Appearance) {
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${COOKIE}=${serializeAppearance(appearance)}; path=/; max-age=31536000; SameSite=Lax${secure}`;
}

/**
 * Holds the person's look, saved in a cookie for this browser. `initial` is
 * what the server read from that cookie, so the sidebar renders right first
 * time. It puts the look on <html> as it mounts too: the pre-paint script runs
 * only on a full page load, not when sign-in moves on to /app, and menus open
 * outside .pw-app, so without it they have no colours. Leaving /app takes the attributes and variables off <html>, so pages
 * outside the app keep their own look.
 */
export function AppearanceProvider({ initial, children }: { initial: Appearance; children: React.ReactNode }) {
  const [appearance, setAppearance] = useState<Appearance>(initial);
  const [customizing, setCustomizing] = useState(false);

  const save = useCallback((next: Appearance) => {
    setAppearance(next);
    apply(next);
    writeCookie(next);
  }, []);

  useLayoutEffect(() => {
    apply(initial);
    const old = window.localStorage.getItem(OLD_STORAGE_KEY);
    if (old !== null) {
      window.localStorage.removeItem(OLD_STORAGE_KEY);
      if (!document.cookie.split("; ").some((c) => c.startsWith(`${COOKIE}=`))) save(parseAppearance(old));
    }
    return () => {
      const root = document.documentElement;
      for (const name of LOOK_ATTRIBUTES) root.removeAttribute(name);
      for (const name of LOOK_VARS) root.style.removeProperty(name);
    };
  }, [save]);

  const value: AppearanceContext = {
    appearance,
    update: (change) => save({ ...appearance, ...change }),
    replace: save,
    reset: () => save(DEFAULT_APPEARANCE),
    customizing,
    setCustomizing,
  };
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useAppearance(): AppearanceContext {
  const value = useContext(Context);
  if (!value) throw new Error("useAppearance needs AppearanceProvider");
  return value;
}
