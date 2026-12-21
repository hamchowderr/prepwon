import Link from "next/link";
import { MAIN_NAV, SIGN_IN_HREF, START_HREF } from "@/lib/site";
import { Logo, type Tone } from "./logo";
import { MobileMenu } from "./mobile-menu";
import { NightNav } from "./night-nav";

/** Site header: Product, Who It's For, Integrations, Sign in, Start free; a menu button under 760px. */
export function SiteHeader({ tone }: { tone: Tone }) {
  if (tone === "night") return <NightNav />;
  return (
    <header className="bg-[#fbf6ee] [border-bottom:1px_solid_#d9d4e6]">
      <div className="wrap flex min-h-[72px] flex-wrap items-center gap-[28px] pt-[8px] pb-[8px]">
        <Logo tone="day" />
        <nav aria-label="Main" className="nav hide-sm flex flex-wrap gap-[22px]">
          {MAIN_NAV.map((link) => {
            return (
              <Link
                key={link.href}
                href={link.href}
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
          <MobileMenu tone="day" />
        </div>
      </div>
    </header>
  );
}
