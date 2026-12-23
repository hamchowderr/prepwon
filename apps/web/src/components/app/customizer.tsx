"use client";

import { Ban, RotateCcw, Shuffle, X } from "lucide-react";
import { useAppearance } from "@/components/app/appearance";
import { secondaryAction } from "@/components/app/parts";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { useSidebar } from "@/components/ui/sidebar";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import {
  type Appearance,
  COLORS,
  DEFAULT_APPEARANCE,
  DISPLAY_FONTS,
  FONTS,
  LAYOUTS,
  look,
  MODES,
  PRESETS,
  RADII,
  randomAppearance,
  randomCollapse,
  SCALES,
  SIDEBAR_COLLAPSIBLES,
  SIDEBAR_VARIANTS,
} from "@/lib/appearance";
import { cn } from "@/lib/utils";

/** The label sits beside its choices, or above them in a narrow `@container`. */
function Control({ id, label, className, children }: { id: string; label: string; className?: string; children: React.ReactNode }) {
  return (
    <div className={cn("flex min-w-0 items-center gap-3 @max-xs:flex-col @max-xs:items-stretch @max-xs:gap-1.5", className)}>
      <span id={id} className="w-28 shrink-0 @max-xs:w-auto text-[0.8125rem] font-semibold whitespace-nowrap text-pw-ink2">
        {label}
      </span>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

const trigger = "w-full data-[size=default]:h-10 sm:data-[size=default]:h-8 border-pw-line bg-pw-surface text-pw-ink dark:bg-pw-surface dark:hover:bg-pw-panel";
const item = cn(
  "h-10 cursor-pointer border-pw-line px-0.5 text-xs text-pw-ink2 sm:h-8",
  "data-[state=on]:bg-pw-hl data-[state=on]:font-bold data-[state=on]:text-pw-ink",
);

function Toggles({
  id,
  label,
  value,
  list,
  onChange,
  className,
}: {
  id: string;
  label: string;
  value: string;
  list: readonly { id: string; label: React.ReactNode; name?: string }[];
  onChange: (value: string) => void;
  className?: string;
}) {
  return (
    <Control id={id} label={label} className={className}>
      <ToggleGroup type="single" variant="outline" value={value} onValueChange={onChange} aria-labelledby={id} className="grid w-full auto-cols-fr grid-flow-col">
        {list.map((o) => (
          <ToggleGroupItem key={o.id} value={o.id} aria-label={o.name} className={item}>
            {o.label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </Control>
  );
}

function Swatch({ colour }: { colour: string }) {
  return <span aria-hidden="true" className="size-3.5 shrink-0 rounded-full" style={{ background: colour }} />;
}

function ChartSwatch({ colours }: { colours: readonly string[] }) {
  return (
    <span aria-hidden="true" className="flex shrink-0 gap-0.5">
      {colours.map((c) => (
        <span key={c} className="h-3.5 w-1.5 rounded-sm" style={{ background: c }} />
      ))}
    </span>
  );
}

const none = { id: "none", label: <Ban className="size-4" aria-hidden="true" />, name: "None" };

export function ScaleAndRadius() {
  const { appearance, update } = useAppearance();
  return (
    <>
      <Toggles
        id="look-scale"
        label="Scale"
        value={appearance.scale}
        list={SCALES.map((s) => (s.id === "none" ? none : s))}
        onChange={(scale) => update({ scale: (scale || "none") as Appearance["scale"] })}
      />

      <Toggles
        id="look-radius"
        label="Radius"
        value={appearance.radius === "default" ? "" : appearance.radius}
        list={RADII.map((r) => (r.id === "none" ? none : r))}
        // Pressing the chosen corner again goes back to the preset's own corners.
        onChange={(radius) => update({ radius: (radius || "default") as Appearance["radius"] })}
      />
    </>
  );
}

export function ColorMode() {
  const { appearance, update } = useAppearance();
  return (
    <Toggles
      id="look-mode"
      label="Color Mode"
      value={appearance.mode}
      list={MODES}
      onChange={(mode) => mode && update({ mode: mode as Appearance["mode"] })}
    />
  );
}

/** The content layout and the sidebar's collapse and variant. Only on wide screens, where they apply. */
export function PageLayout() {
  const { appearance, update } = useAppearance();
  const { open, setOpen } = useSidebar();
  return (
    <>
      <Toggles
        id="look-layout"
        label="Content Layout"
        value={appearance.layout}
        list={LAYOUTS}
        onChange={(layout) => layout && update({ layout: layout as Appearance["layout"] })}
        className="hidden lg:flex"
      />

      <Toggles
        id="look-collapse"
        label="Sidebar Collapse"
        value={open ? "expanded" : appearance.sidebarCollapsible}
        list={[{ id: "expanded", label: "Expanded" }, ...SIDEBAR_COLLAPSIBLES]}
        onChange={(collapse) => {
          if (!collapse) return;
          if (collapse === "expanded") return setOpen(true);
          update({ sidebarCollapsible: collapse as Appearance["sidebarCollapsible"] });
          setOpen(false);
        }}
        className="hidden lg:flex"
      />

      <Toggles
        id="look-variant"
        label="Sidebar Variant"
        value={appearance.sidebarVariant}
        list={SIDEBAR_VARIANTS}
        onChange={(variant) => variant && update({ sidebarVariant: variant as Appearance["sidebarVariant"] })}
        className="hidden lg:flex"
      />
    </>
  );
}

/** Random and Reset. */
export function LookActions() {
  const { appearance, replace, reset } = useAppearance();
  const { setOpen } = useSidebar();
  return (
    <div className="grid grid-cols-2 gap-2">
      <button
        type="button"
        onClick={() => {
          const next = randomAppearance(appearance);
          const collapse = randomCollapse();
          replace(collapse === "expanded" ? next : { ...next, sidebarCollapsible: collapse });
          setOpen(collapse === "expanded");
        }}
        className={cn(secondaryAction, "px-2 leading-tight sm:min-h-8")}
      >
        <Shuffle className="size-4" aria-hidden="true" />
        Random
      </button>
      <button
        type="button"
        onClick={() => {
          setOpen(true);
          reset();
        }}
        className={cn(secondaryAction, "px-2 leading-tight sm:min-h-8")}
      >
        <RotateCcw className="size-4" aria-hidden="true" />
        Reset to Default
      </button>
    </div>
  );
}

/** The preset's own accent and chart colours, which Default stands for. */
export function defaultColors(appearance: Appearance): { accent: string; chart: string[] } {
  const palette = look({ ...appearance, color: "default", chart: "default" }).vars;
  const accent = palette["--pw-accent"] ?? "";
  return {
    accent,
    chart: [1, 0.8, 0.62, 0.45, 0.3].map((share) => (share === 1 ? accent : `color-mix(in oklab, ${accent} ${share * 100}%, ${palette["--pw-bg"]})`)),
  };
}

/** A preset starts from the defaults, like the kit's preset picker; light or dark stays. */
export const fromPreset = (appearance: Appearance, preset: string): Appearance => ({ ...DEFAULT_APPEARANCE, mode: appearance.mode, preset: preset as Appearance["preset"] });

/**
 * Every look setting, in the order of a dashboard theme customizer: preset,
 * theme colour, chart colours, font, display font, scale, radius, light or dark,
 * content layout and the sidebar's collapse and variant, then Random and Reset.
 * Changes apply at once and are saved for this browser. The Settings page shows
 * the same options laid open (AppearanceSettings).
 */
function CustomizeOptions() {
  const { appearance, update, replace } = useAppearance();
  const preset = defaultColors(appearance);

  return (
    <div className="grid gap-2.5">
      <Control id="look-preset" label="Theme Preset">
        <Select
          value={appearance.preset}
          onValueChange={(id) => replace(fromPreset(appearance, id))}
        >
          <SelectTrigger aria-labelledby="look-preset" className={trigger}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {PRESETS.map((p) => (
              <SelectItem key={p.id} value={p.id}>
                <span aria-hidden="true" className="flex shrink-0 overflow-hidden rounded-full border border-pw-line">
                  <span className="size-3.5" style={{ background: p[appearance.mode].bg }} />
                  <span className="size-3.5" style={{ background: p[appearance.mode].accent }} />
                </span>
                {p.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Control>

      <Control id="look-color" label="Theme Color">
        <Select value={appearance.color} onValueChange={(color) => update({ color: color as Appearance["color"] })}>
          <SelectTrigger aria-labelledby="look-color" className={trigger}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="default">
              <Swatch colour={preset.accent} />
              Default
            </SelectItem>
            {COLORS.map((c) => (
              <SelectItem key={c.id} value={c.id}>
                <Swatch colour={c.shades[0]} />
                {c.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Control>

      <Control id="look-chart" label="Chart Colors">
        <Select value={appearance.chart} onValueChange={(chart) => update({ chart: chart as Appearance["chart"] })}>
          <SelectTrigger aria-labelledby="look-chart" className={trigger}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="default">
              <ChartSwatch colours={preset.chart} />
              Default
            </SelectItem>
            {COLORS.map((c) => (
              <SelectItem key={c.id} value={c.id}>
                <ChartSwatch colours={c.shades} />
                {c.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Control>

      <Control id="look-font" label="Font">
        <Select value={appearance.font} onValueChange={(font) => update({ font: font as Appearance["font"] })}>
          <SelectTrigger aria-labelledby="look-font" className={trigger}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="default">Default</SelectItem>
            {FONTS.map((f) => (
              <SelectItem key={f.id} value={f.id} style={{ fontFamily: `var(--font-${f.id})` }}>
                {f.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Control>

      <Control id="look-display-font" label="Display Font">
        <Select
          value={appearance.displayFont}
          onValueChange={(displayFont) => update({ displayFont: displayFont as Appearance["displayFont"] })}
        >
          <SelectTrigger aria-labelledby="look-display-font" className={trigger}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="default">Default</SelectItem>
            {DISPLAY_FONTS.map((f) => (
              <SelectItem key={f.id} value={f.id} style={{ fontFamily: `var(--font-${f.id})` }}>
                {f.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Control>

      <ScaleAndRadius />
      <ColorMode />
      <PageLayout />
      <LookActions />
    </div>
  );
}

/**
 * The same options in a panel on the right that leaves the page in view, opened
 * from the header or the user menu. A press anywhere outside closes it. Every
 * option fits without scrolling; a very short window can still scroll it, with
 * no scroll bar.
 */
export function CustomizePanel({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Sheet modal={false} open={open} onOpenChange={onOpenChange}>
      <SheetContent
        showCloseButton={false}
        className="scrollbar-hide w-full gap-3 overflow-y-auto border-pw-line bg-pw-surface p-4 text-pw-ink sm:max-w-[25rem]"
        // The user menu hands focus back to its button as it closes; only a press outside closes the panel.
        onFocusOutside={(event) => event.preventDefault()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <SheetTitle className="text-pw-ink">Customize</SheetTitle>
            <SheetDescription className="text-xs text-pw-ink3">Changes are saved on this device.</SheetDescription>
          </div>
          <SheetClose
            aria-label="Close"
            className="-mt-1 -mr-1 flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-pw-8 border-0 bg-transparent text-pw-ink2 hover:bg-pw-hl hover:text-pw-ink"
          >
            <X className="size-4" aria-hidden="true" />
          </SheetClose>
        </div>
        <CustomizeOptions />
      </SheetContent>
    </Sheet>
  );
}
