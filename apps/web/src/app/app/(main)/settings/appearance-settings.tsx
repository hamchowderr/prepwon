"use client";

import { Check } from "lucide-react";
import { useAppearance } from "@/components/app/appearance";
import { ColorMode, defaultColors, fromPreset, LookActions, PageLayout, ScaleAndRadius } from "@/components/app/customizer";
import { Panel, PanelHead } from "@/components/app/parts";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { type Appearance, COLORS, DISPLAY_FONTS, FONTS, look, PRESETS } from "@/lib/appearance";
import { cn } from "@/lib/utils";

const tile = cn(
  "h-auto min-w-0 cursor-pointer rounded-pw-8 border-pw-line p-1.5 text-pw-ink2 hover:bg-pw-hl hover:text-pw-ink",
  "data-[state=on]:border-pw-accent data-[state=on]:bg-pw-hl data-[state=on]:font-bold data-[state=on]:text-pw-ink",
);

/** One setting with every choice in view. `now` names the chosen one where the choices carry no words. */
function Choices({
  id,
  label,
  now,
  value,
  onChange,
  className,
  grid,
  children,
}: {
  id: string;
  label: string;
  now?: string;
  value: string;
  onChange: (value: string) => void;
  className?: string;
  grid: string;
  children: React.ReactNode;
}) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-1.5", className)}>
      <div className="flex items-baseline justify-between gap-3 text-[0.8125rem]">
        <span id={id} className="font-semibold text-pw-ink2">
          {label}
        </span>
        {now && <span className="text-pw-ink3">{now}</span>}
      </div>
      <ToggleGroup
        type="single"
        variant="outline"
        spacing={2}
        value={value}
        // Pressing the chosen one again keeps it.
        onValueChange={(next) => next && onChange(next)}
        aria-labelledby={id}
        className={cn("grid w-full flex-1 items-stretch", grid)}
      >
        {children}
      </ToggleGroup>
    </div>
  );
}

/** The app in small, in a preset's own colours. */
function MiniApp({ vars }: { vars: Record<string, string> }) {
  const line = (width: string, color: string) => <span className={cn("h-1 rounded-full", width)} style={{ background: vars[color] }} />;
  return (
    <span aria-hidden="true" className="flex min-h-12 w-full flex-1 overflow-hidden rounded-pw-6 border border-pw-line" style={{ background: vars["--pw-bg"] }}>
      <span className="flex w-1/4 flex-col gap-1 p-1.5" style={{ background: vars["--pw-panel"] }}>
        {line("w-full", "--pw-accent")}
        {line("w-full", "--pw-ink3")}
        {line("w-2/3", "--pw-ink3")}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-1 p-1.5">
        {line("w-1/2", "--pw-ink")}
        <span className="flex flex-1 flex-col justify-between gap-1 rounded-[3px] border p-1" style={{ background: vars["--pw-surface"], borderColor: vars["--pw-line"] }}>
          {line("w-3/4", "--pw-ink3")}
          <span className="h-1.5 w-1/3 rounded-[2px]" style={{ background: vars["--pw-accent"] }} />
        </span>
      </span>
    </span>
  );
}

/** Theme or chart colours, one box each. A chart's box shows its five shades. */
function Colors({ id, label, value, preset, onChange }: { id: string; label: string; value: string; preset: readonly string[]; onChange: (value: string) => void }) {
  const list = [{ id: "default", label: "Default", shades: preset }, ...COLORS.map((c) => ({ ...c, shades: preset.length === 1 ? [c.shades[0]] : c.shades }))];
  return (
    <Choices id={id} label={label} now={list.find((c) => c.id === value)?.label} value={value} onChange={onChange} grid="grid-cols-6 sm:grid-cols-9">
      {list.map((c) => (
        <ToggleGroupItem key={c.id} value={c.id} aria-label={c.label} title={c.label} className={cn(tile, "relative h-9 p-1")}>
          <span aria-hidden="true" className="flex size-full overflow-hidden rounded-[4px]">
            {c.shades.map((shade) => (
              <span key={shade} className="flex-1" style={{ background: shade }} />
            ))}
          </span>
          {c.id === value && (
            <span aria-hidden="true" className="absolute grid size-4 place-items-center rounded-full bg-pw-surface text-pw-ink">
              <Check className="size-3" />
            </span>
          )}
        </ToggleGroupItem>
      ))}
    </Choices>
  );
}

/** Each font written in itself. `spans` keeps every row full. */
function Fonts({ id, label, value, list, spans, onChange }: { id: string; label: string; value: string; list: readonly { id: string; label: string }[]; spans: (index: number) => string; onChange: (value: string) => void }) {
  return (
    <Choices id={id} label={label} value={value} onChange={onChange} className="flex-1" grid="grid-cols-6 sm:grid-cols-12 lg:max-xl:grid-cols-6">
      {[{ id: "default", label: "Default" }, ...list].map((f, i) => (
        <ToggleGroupItem
          key={f.id}
          value={f.id}
          className={cn(tile, "min-h-11 px-1 text-center text-[0.8125rem] leading-tight whitespace-normal", spans(i))}
          style={f.id === "default" ? undefined : { fontFamily: `var(--font-${f.id})` }}
        >
          {f.label}
        </ToggleGroupItem>
      ))}
    </Choices>
  );
}

/** Every Customize option laid open, so the whole look is picked from what it looks like. The header's panel holds the same options. */
export function AppearanceSettings() {
  const { appearance, update, replace } = useAppearance();
  const own = defaultColors(appearance);
  return (
    <div className="grid flex-1 gap-4 lg:max-h-[46rem] lg:grid-cols-2">
      <Panel className="flex min-w-0 flex-col">
        <PanelHead title="Colors" />
        <div className="flex flex-1 flex-col gap-4 px-4 pb-4 sm:px-5 sm:pb-5">
          <ColorMode />
          <Choices id="look-preset" label="Theme Preset" value={appearance.preset} onChange={(id) => replace(fromPreset(appearance, id))} className="flex-1" grid="grid-cols-2 sm:grid-cols-4">
            {PRESETS.map((p) => (
              <ToggleGroupItem key={p.id} value={p.id} className={cn(tile, "flex-col gap-1.5 text-xs")}>
                <MiniApp vars={look({ ...fromPreset(appearance, p.id) }).vars} />
                {p.label}
              </ToggleGroupItem>
            ))}
          </Choices>
          <Colors id="look-color" label="Theme Color" value={appearance.color} preset={[own.accent]} onChange={(color) => update({ color: color as Appearance["color"] })} />
          <Colors id="look-chart" label="Chart Colors" value={appearance.chart} preset={own.chart} onChange={(chart) => update({ chart: chart as Appearance["chart"] })} />
        </div>
      </Panel>
      <Panel className="flex min-w-0 flex-col">
        <PanelHead title="Text And Layout" aside="Saved On This Device" />
        <div className="flex flex-1 flex-col gap-4 px-4 pb-4 sm:px-5 sm:pb-5">
          {/* Seven: four then three on a wide screen, two, two and three on a phone. */}
          <Fonts
            id="look-font"
            label="Font"
            value={appearance.font}
            list={FONTS}
            spans={(i) => cn(i < 4 ? "col-span-3" : "col-span-2 sm:col-span-4 lg:max-xl:col-span-2")}
            onChange={(font) => update({ font: font as Appearance["font"] })}
          />
          <Fonts
            id="look-display-font"
            label="Display Font"
            value={appearance.displayFont}
            list={DISPLAY_FONTS}
            spans={() => "col-span-3"}
            onChange={(displayFont) => update({ displayFont: displayFont as Appearance["displayFont"] })}
          />
          <div className="grid gap-2.5">
            <ScaleAndRadius />
            <PageLayout />
          </div>
          <LookActions />
        </div>
      </Panel>
    </div>
  );
}
