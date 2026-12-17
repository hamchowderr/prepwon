"use client";

import { useState } from "react";
import { useAppearance } from "@/components/app/appearance";
import { Panel, PanelHead, secondaryAction } from "@/components/app/parts";
import { ACCENTS, SIZES, THEMES } from "@/lib/appearance";
import { authClient } from "@/lib/auth-client";
import { cn } from "@/lib/utils";

const PREVIEW = {
  night: { bg: "#12131f", surface: "#1c1d30", ink: "#f2eee6", line: "#2c2d44", accent: "#f2b89a" },
  paper: { bg: "#fbf6ee", surface: "#fffefa", ink: "#1e2033", line: "#e2dccf", accent: "#3b426d" },
} as const;

const option = (on: boolean) =>
  cn(
    "min-h-10 cursor-pointer rounded-[8px] border border-pw-line bg-transparent px-3 text-sm text-pw-ink2 hover:bg-pw-hl",
    on && "border-2 border-pw-accent bg-pw-hl font-bold text-pw-ink",
  );

/** Theme, accent and text size, saved in this browser (DESIGN.md: the Customize panel). */
export function AppearanceSettings() {
  const { appearance, update, reset } = useAppearance();
  return (
    <Panel>
      <PanelHead title="Appearance" aside="Saved on this device" />
      <div className="flex flex-col gap-5 px-5 pb-5">
        <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
          <legend className="mb-2 text-sm font-bold text-pw-ink">Theme</legend>
          <div className="grid gap-3 sm:grid-cols-2">
            {THEMES.map((t) => {
              const p = PREVIEW[t.id];
              const on = appearance.theme === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => update({ theme: t.id })}
                  className={cn(option(on), "flex flex-col items-stretch gap-2 p-2 text-left")}
                >
                  <span
                    aria-hidden="true"
                    className="flex h-20 gap-1.5 rounded-[6px] p-2"
                    style={{ background: p.bg, border: `1px solid ${p.line}` }}
                  >
                    <span className="w-1/4 rounded-[4px]" style={{ background: p.surface }} />
                    <span className="flex flex-1 flex-col gap-1.5">
                      <span className="h-2.5 w-3/4 rounded" style={{ background: p.ink }} />
                      <span className="h-2 w-1/2 rounded opacity-60" style={{ background: p.ink }} />
                      <span className="mt-auto h-4 w-1/3 rounded" style={{ background: p.accent }} />
                    </span>
                  </span>
                  <span className="px-1">{t.label}</span>
                </button>
              );
            })}
          </div>
        </fieldset>
        <fieldset className="m-0 border-0 p-0">
          <legend className="mb-2 text-sm font-bold text-pw-ink">Accent colour</legend>
          <div className="flex flex-wrap gap-2">
            {ACCENTS.map((a) => (
              <button
                key={a.id}
                type="button"
                aria-pressed={appearance.accent === a.id}
                onClick={() => update({ accent: a.id })}
                className={cn(option(appearance.accent === a.id), "flex items-center gap-2")}
              >
                <span
                  aria-hidden="true"
                  className="size-4 rounded-full border border-pw-line"
                  style={{ background: a.swatch || "var(--pw-accent)" }}
                />
                {a.label}
              </button>
            ))}
          </div>
        </fieldset>
        <fieldset className="m-0 border-0 p-0">
          <legend className="mb-2 text-sm font-bold text-pw-ink">Text size</legend>
          <div className="grid max-w-[24rem] grid-cols-3 gap-2">
            {SIZES.map((s) => (
              <button
                key={s.id}
                type="button"
                aria-pressed={appearance.size === s.id}
                onClick={() => update({ size: s.id })}
                className={option(appearance.size === s.id)}
              >
                {s.label}
              </button>
            ))}
          </div>
        </fieldset>
        <div>
          <button type="button" onClick={reset} className={secondaryAction}>
            Reset to default
          </button>
        </div>
      </div>
    </Panel>
  );
}

export function SignOutButton() {
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      disabled={busy}
      className={secondaryAction}
      onClick={async () => {
        setBusy(true);
        await authClient.signOut();
        window.location.assign("/sign-in");
      }}
    >
      {busy ? "Signing out…" : "Sign out"}
    </button>
  );
}
