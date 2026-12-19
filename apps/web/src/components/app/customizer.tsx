"use client";

import { Shuffle } from "lucide-react";
import { useAppearance } from "@/components/app/appearance";
import { secondaryAction } from "@/components/app/parts";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import {
  ACCENTS,
  type Appearance,
  COLLAPSES,
  FONTS,
  LAYOUTS,
  RADII,
  randomAppearance,
  SIDEBARS,
  SIZES,
  THEMES,
} from "@/lib/appearance";
import { cn } from "@/lib/utils";

const option = (on: boolean) =>
  cn(
    "min-h-10 cursor-pointer rounded-pw-8 border border-pw-line bg-transparent px-2 text-sm whitespace-nowrap text-pw-ink2 hover:bg-pw-hl",
    on && "border-2 border-pw-accent bg-pw-hl font-bold text-pw-ink",
  );

function Group({ title, aside, className, children }: { title: string; aside?: string; className?: string; children: React.ReactNode }) {
  return (
    <fieldset className={cn("m-0 min-w-0 border-0 p-0", className)}>
      <legend className="mb-2 flex w-full items-baseline justify-between gap-3 text-sm font-bold text-pw-ink">
        {title}
        {aside ? <span className="text-xs font-normal text-pw-ink3">{aside}</span> : null}
      </legend>
      {children}
    </fieldset>
  );
}

function Choices<K extends keyof Appearance>({
  field,
  list,
  columns,
}: {
  field: K;
  list: readonly { id: Appearance[K]; label: string }[];
  columns: string;
}) {
  const { appearance, update } = useAppearance();
  return (
    <div className={cn("grid gap-2", columns)}>
      {list.map((o) => (
        <button
          key={o.id}
          type="button"
          aria-pressed={appearance[field] === o.id}
          onClick={() => update({ [field]: o.id } as Partial<Appearance>)}
          className={option(appearance[field] === o.id)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/**
 * Every look setting: colour theme, accent, corners, scale, font, sidebar and
 * content width, with Random and Reset. Changes apply at once and are saved
 * for this browser. `wide` lays it out for the Settings page.
 */
export function CustomizeOptions({ wide = false }: { wide?: boolean }) {
  const { appearance, update, replace, reset } = useAppearance();
  const theme = THEMES.find((t) => t.id === appearance.theme) ?? THEMES[0];
  const accentLabel = ACCENTS.find((a) => a.id === appearance.accent)?.label;

  const themes = (
    <Group title="Theme">
      <div className={cn("grid grid-cols-2 gap-2", wide && "sm:grid-cols-3")}>
        {THEMES.map((t) => {
          const p = t.swatch;
          const on = appearance.theme === t.id;
          return (
            <button
              key={t.id}
              type="button"
              aria-pressed={on}
              onClick={() => update({ theme: t.id })}
              className={cn(option(on), "flex flex-col items-stretch gap-1.5 p-1.5 text-left")}
            >
              <span
                aria-hidden="true"
                className="flex h-11 gap-1.5 rounded-pw-6 p-1.5"
                style={{ background: p.bg, border: `1px solid ${p.line}` }}
              >
                <span className="w-1/4 rounded-pw-4" style={{ background: p.surface }} />
                <span className="flex flex-1 flex-col gap-1">
                  <span className="h-1.5 w-3/4 rounded" style={{ background: p.ink }} />
                  <span className="h-1.5 w-1/2 rounded opacity-60" style={{ background: p.ink }} />
                  <span className="mt-auto h-2.5 w-1/3 rounded" style={{ background: p.accent }} />
                </span>
              </span>
              <span className="px-1">{t.label}</span>
            </button>
          );
        })}
      </div>
    </Group>
  );

  const accents = (
    <Group title="Accent" aside={accentLabel}>
      <div className="grid grid-cols-6 gap-2">
        {ACCENTS.map((a) => {
          const on = appearance.accent === a.id;
          const colour = a.id === "default" ? theme.swatch.accent : theme.mode === "light" ? a.light : a.dark;
          return (
            <button
              key={a.id}
              type="button"
              aria-pressed={on}
              aria-label={a.label}
              title={a.label}
              onClick={() => update({ accent: a.id })}
              className={cn(option(on), "flex items-center justify-center px-0")}
            >
              <span aria-hidden="true" className="size-5 rounded-full" style={{ background: colour }} />
            </button>
          );
        })}
      </div>
    </Group>
  );

  const fonts = (
    <Group title="Font">
      <div className={cn("grid grid-cols-2 gap-2", wide && "sm:grid-cols-3")}>
        {FONTS.map((f) => (
          <button
            key={f.id}
            type="button"
            aria-pressed={appearance.font === f.id}
            onClick={() => update({ font: f.id })}
            className={option(appearance.font === f.id)}
            style={{ fontFamily: `${f.family}, system-ui, sans-serif` }}
          >
            {f.label}
          </button>
        ))}
      </div>
    </Group>
  );

  const sizing = (
    <>
      <Group title="Corners">
        <Choices field="radius" list={RADII} columns="grid-cols-5" />
      </Group>
      <Group title="Scale">
        <Choices field="size" list={SIZES} columns="grid-cols-3" />
      </Group>
    </>
  );

  // The sidebar is a slide-over on phones, and the width only matters on wide screens.
  const layout = (
    <>
      <Group title="Sidebar" className="hidden md:block">
        <Choices field="sidebar" list={SIDEBARS} columns="grid-cols-3" />
      </Group>
      <div className={cn("hidden gap-5 md:grid", wide && "lg:grid-cols-2")}>
        <Group title="Sidebar Collapses">
          <Choices field="collapse" list={COLLAPSES} columns="grid-cols-2" />
        </Group>
        <Group title="Content Width" className="hidden lg:block">
          <Choices field="layout" list={LAYOUTS} columns="grid-cols-2" />
        </Group>
      </div>
    </>
  );

  const actions = (
    <div className={cn("grid grid-cols-2 gap-2", !wide && "sm:flex")}>
      <button type="button" onClick={() => replace(randomAppearance(appearance))} className={secondaryAction}>
        <Shuffle className="size-4" aria-hidden="true" />
        Random
      </button>
      <button type="button" onClick={reset} className={secondaryAction}>
        Reset to Default
      </button>
    </div>
  );

  if (wide)
    return (
      <div className="grid gap-5 lg:grid-cols-2 lg:gap-x-8">
        <div className="flex min-w-0 flex-col gap-5">
          {themes}
          {accents}
          {fonts}
        </div>
        {/* Spread over the full height of the Theme column, so it ends level with Font. */}
        <div className="flex min-w-0 flex-col gap-5 lg:justify-between">
          {sizing}
          {layout}
          {actions}
        </div>
      </div>
    );
  return (
    <div className="flex flex-col gap-5">
      {themes}
      {accents}
      {sizing}
      {fonts}
      {layout}
      {actions}
    </div>
  );
}

/** The same options in a panel on the right, opened from the user menu. */
export function CustomizeSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full gap-0 overflow-y-auto border-pw-line bg-pw-surface text-pw-ink sm:max-w-sm">
        <SheetHeader className="px-5 pt-5">
          <SheetTitle className="text-pw-ink">Customize</SheetTitle>
          <SheetDescription className="text-pw-ink3">Changes apply now and are saved on this device.</SheetDescription>
        </SheetHeader>
        <div className="px-5 pb-6">
          <CustomizeOptions />
        </div>
      </SheetContent>
    </Sheet>
  );
}
