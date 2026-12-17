import Link from "next/link";
import { MAIN_NAV, SIGN_IN_HREF, START_HREF, isCurrent } from "@/lib/site";
import { cn } from "@/lib/utils";
import { Logo, type Tone } from "./logo";
import { MobileMenu } from "./mobile-menu";
import { NightNav } from "./night-nav";

/** Site header: Product, Who It's For, Integrations, Sign in, Start free; a menu button under 760px. */
export function SiteHeader({ tone, current }: { tone: Tone; current: string }) {
  if (tone === "night") return <NightNav current={current} />;
  return (
    <header className="bg-[#fbf6ee] [border-bottom:1px_solid_#d9d4e6]">
      <div className="wrap flex min-h-[72px] flex-wrap items-center gap-[28px] pt-[8px] pb-[8px]">
        <Logo tone="day" />
        <nav aria-label="Main" className="nav hide-sm flex flex-wrap gap-[22px]">
          {MAIN_NAV.map((link) => {
            const here = isCurrent(link.href, current);
            return (
              <Link
                key={link.href}
                href={link.href}
                aria-current={here ? "page" : undefined}
                className={cn(here && "text-[#6b2f22] underline [text-underline-offset:6px]")}
              >
                {link.label}
              </Link>
            );
          })}
        </nav>
        <div className="ml-auto flex items-center gap-[10px]">
          <span className="nav hide-sm">
            <a href={SIGN_IN_HREF} className="p-[10px_8px]">
              Sign In
            </a>
          </span>
          <Link href={START_HREF} className="btn pri">
            Start Free
          </Link>
          <MobileMenu tone="day" current={current} />
        </div>
      </div>
    </header>
  );
}
