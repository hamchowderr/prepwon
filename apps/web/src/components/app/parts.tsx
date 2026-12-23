import { cn } from "@/lib/utils";

/** Every app page's frame: the same small margins and gaps, so pages line up and nothing floats in empty space. */
export const pageFrame = "flex flex-col gap-4 p-4 sm:px-5";

/** A flat card: surface colour, 1px line, 14px corners. */
export function Panel({
  className,
  children,
  ...props
}: React.ComponentProps<"section"> & { children: React.ReactNode }) {
  return (
    <section className={cn("rounded-pw-14 border border-pw-line bg-pw-surface", className)} {...props}>
      {children}
    </section>
  );
}

export function PanelHead({
  title,
  aside,
  className,
  id,
}: {
  title: React.ReactNode;
  aside?: React.ReactNode;
  className?: string;
  id?: string;
}) {
  return (
    <div className={cn("flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-4 pt-3 pb-2 sm:px-5", className)}>
      <h2 id={id} className="m-0 text-base font-extrabold text-pw-ink">
        {title}
      </h2>
      {aside && <div className="text-[0.8125rem] text-pw-ink3">{aside}</div>}
    </div>
  );
}

type Tone = "good" | "warn" | "plain" | "accent" | "live";

const TONES: Record<Tone, string> = {
  good: "bg-pw-good-bg text-pw-good",
  warn: "bg-pw-warn-bg text-pw-warn",
  plain: "bg-pw-panel text-pw-ink3",
  accent: "bg-pw-hl text-pw-ink",
  live: "bg-pw-live text-[#1e2033]",
};

/** Status chip: Connected (good), Needs attention (warn), Not connected (plain). */
export function Chip({ tone = "plain", className, children }: { tone?: Tone; className?: string; children: React.ReactNode }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold whitespace-nowrap",
        TONES[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

/** The marker on every screen that shows sample data. */
export function SampleNote({ children, className }: { children?: React.ReactNode; className?: string }) {
  return (
    <p
      className={cn(
        "m-0 flex flex-wrap items-center gap-2 rounded-pw-10 border border-dashed border-pw-line px-3 py-2 text-[0.8125rem] text-pw-ink3",
        className,
      )}
    >
      <span className="rounded-full bg-pw-live px-2 py-0.5 font-mono text-xs font-medium text-[#1e2033]">Sample</span>
      <span>{children ?? "Sample data shows how this screen works. Your own calls replace it once bookings arrive."}</span>
    </p>
  );
}

export function PageTitle({ title, lede, aside }: { title: React.ReactNode; lede?: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div className="flex max-w-[48rem] flex-col gap-0.5">
        <h1 className="m-0 font-serif text-[1.75rem] leading-[1.15] font-medium text-pw-ink">{title}</h1>
        {lede && <p className="m-0 text-sm text-pw-ink2">{lede}</p>}
      </div>
      {aside}
    </div>
  );
}

export function Logo({ src, alt, size = 20 }: { src: string; alt: string; size?: number }) {
  return (
    <span className="inline-flex h-9 w-9 flex-none items-center justify-center rounded-pw-8 border border-pw-line bg-[#fffefa]">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt={alt} width={size} height={size} style={{ width: size, height: size }} className="object-contain" />
    </span>
  );
}

/** Primary (accent) and secondary (outlined) action styles, 40px+ tall. */
export const primaryAction =
  "inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-pw-6 border-0 bg-pw-accent px-4 text-sm font-bold text-pw-on-accent no-underline transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50";
export const secondaryAction =
  "inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-pw-6 border border-pw-line bg-transparent px-4 text-sm font-bold text-pw-ink no-underline transition-colors hover:bg-pw-hl disabled:cursor-not-allowed disabled:opacity-60";
