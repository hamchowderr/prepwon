"use client";

import { Ban, RotateCcw, Shuffle, X } from "lucide-react";
import { useAppearance } from "@/components/app/appearance";
import { secondaryAction } from "@/components/app/parts";
import { Drawer, DrawerClose, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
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

function Control({ id, label, className, children }: { id: string; label: string; className?: string; children: React.ReactNode }) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-2", className)}>
      <span id={id} className="text-sm font-bold whitespace-nowrap text-pw-ink">
        {label}
      </span>
      {children}
    </div>
  );
}

const trigger = "h-10 w-full border-pw-line bg-pw-surface text-pw-ink dark:bg-pw-surface dark:hover:bg-pw-panel";
const item = cn(
  "h-10 flex-1 cursor-pointer border-pw-line text-pw-ink2",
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
      <ToggleGroup type="single" variant="outline" value={value} onValueChange={onChange} aria-labelledby={id} className="w-full">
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

/**
 * Every look setting, in the order of a dashboard theme customizer: preset,
 * theme colour, chart colours, font, display font, scale, radius, light or dark,
 * content layout and the sidebar's collapse and variant, then Random and Reset.
 * Changes apply at once and are saved for this browser. The layout and sidebar
 * settings only show on wide screens, where they apply. `wide` lays the options
 * out in two even columns for the Settings page.
 */
export function CustomizeOptions({ wide = false }: { wide?: boolean }) {
  const { appearance, update, replace, reset } = useAppearance();
  const { open, setOpen } = useSidebar();
  const palette = look({ ...appearance, color: "default", chart: "default" }).vars;
  const presetAccent = palette["--pw-accent"] ?? "";
  const defaultChart = [1, 0.8, 0.62, 0.45, 0.3].map((share) =>
    share === 1 ? presetAccent : `color-mix(in oklab, ${presetAccent} ${share * 100}%, ${palette["--pw-bg"]})`,
  );

  return (
    <div className={cn("grid gap-5", wide && "lg:grid-flow-col lg:grid-cols-2 lg:grid-rows-6 lg:gap-x-8")}>
      <Control id="look-preset" label="Theme Preset">
        <Select
          value={appearance.preset}
          // A preset starts from the defaults, like the kit's preset picker; light or dark stays.
          onValueChange={(preset) => replace({ ...DEFAULT_APPEARANCE, mode: appearance.mode, preset: preset as Appearance["preset"] })}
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
              <Swatch colour={presetAccent} />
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
              <ChartSwatch colours={defaultChart} />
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

      <Toggles
        id="look-mode"
        label="Color Mode"
        value={appearance.mode}
        list={MODES}
        onChange={(mode) => mode && update({ mode: mode as Appearance["mode"] })}
      />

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

      <div className="grid grid-cols-2 gap-2 self-end">
        <button
          type="button"
          onClick={() => {
            const next = randomAppearance(appearance);
            const collapse = randomCollapse();
            replace(collapse === "expanded" ? next : { ...next, sidebarCollapsible: collapse });
            setOpen(collapse === "expanded");
          }}
          className={cn(secondaryAction, "px-3 whitespace-nowrap")}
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
          className={cn(secondaryAction, "px-3 whitespace-nowrap")}
        >
          <RotateCcw className="size-4" aria-hidden="true" />
          Reset to Default
        </button>
      </div>
    </div>
  );
}

/** The same options in a panel on the right that leaves the page in view, opened from the header or the user menu. */
export function CustomizePanel({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Drawer direction="right" modal={false} open={open} onOpenChange={onOpenChange}>
      {/* The panel scrolls inside, so vaul's drag area past its edge never makes it scroll sideways. */}
      <DrawerContent className="gap-0 border-pw-line bg-pw-surface text-pw-ink data-[vaul-drawer-direction=right]:w-full data-[vaul-drawer-direction=right]:sm:max-w-sm">
        <div data-slot="customize-scroll" className="min-h-0 flex-1 overflow-y-auto">
          <DrawerHeader className="relative px-5 pt-5 pr-14 text-left">
            <DrawerClose
              aria-label="Close"
              className="absolute top-4 right-4 flex size-9 cursor-pointer items-center justify-center rounded-pw-8 border-0 bg-transparent text-pw-ink2 hover:bg-pw-hl hover:text-pw-ink"
            >
              <X className="size-4" aria-hidden="true" />
            </DrawerClose>
            <DrawerTitle className="text-pw-ink">Customize</DrawerTitle>
            <DrawerDescription className="text-pw-ink3">Changes apply now and are saved on this device.</DrawerDescription>
          </DrawerHeader>
          <div className="px-5 pb-6">
            <CustomizeOptions />
          </div>
        </div>
      </DrawerContent>
    </Drawer>
  );
}
