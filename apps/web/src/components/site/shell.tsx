import { cn } from "@/lib/utils";
import { SiteFooter } from "./footer";
import { SiteHeader } from "./header";
import type { Tone } from "./logo";

/** Page frame: skip link, header, main, footer, in the Night (home) or Day palette. */
export function SiteShell({
  tone,
  current,
  children,
  className,
  before,
}: {
  tone: Tone;
  current: string;
  children: React.ReactNode;
  className?: string;
  /** Rendered first inside the root, before the header (the home page's industry radios and glows). */
  before?: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        tone,
        "root relative flex min-h-screen flex-col overflow-x-clip",
        tone === "night"
          ? "font-sans text-[16px] leading-[1.55] font-normal"
          : "font-sans text-[16px] leading-[1.5]",
        className,
      )}
    >
      {before}
      <a className="skip" href="#main">
        Skip to content
      </a>
      <SiteHeader tone={tone} current={current} />
      <main id="main" className="relative flex-1">
        {children}
      </main>
      <SiteFooter tone={tone} />
    </div>
  );
}
