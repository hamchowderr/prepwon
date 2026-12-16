import Link from "next/link";
import { MAIN_NAV, SIGN_IN_HREF, START_HREF, isCurrent } from "@/lib/site";
import { cn } from "@/lib/utils";
import { Logo, type Tone } from "./logo";
import { MobileMenu } from "./mobile-menu";

/** Site header: Product, Who it's for, Integrations, Pricing, Sign in, Start free; a menu button under 760px. */
export function SiteHeader({ tone, current }: { tone: Tone; current: string }) {
  if (tone === "night") {
    return (
      <header className="relative z-[2] pt-[18px]">
        <div className="w">
          <div className="flex min-h-[60px] items-center gap-[28px] rounded-[16px] [border:1px_solid_rgba(241,236,246,.10)] bg-[rgba(22,23,42,.6)] p-[0_10px_0_18px] [backdrop-filter:blur(14px)]">
            <Logo tone="night" />
            <nav aria-label="Main" className="nl hide-sm ml-[12px] flex gap-[18px]">
              {MAIN_NAV.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  aria-current={isCurrent(link.href, current) ? "page" : undefined}
                  className={cn(isCurrent(link.href, current) && "text-[#f3efe7]")}
                >
                  {link.label}
                </Link>
              ))}
            </nav>
            <div className="nl ml-auto flex items-center gap-[8px]">
              <a href={SIGN_IN_HREF} className="hide-sm">
                Sign in
              </a>
              <Link href={START_HREF} className="b bp min-h-[42px] p-[0_18px] text-[#1e2033]">
                Start free
              </Link>
              <MobileMenu tone="night" current={current} />
            </div>
          </div>
        </div>
      </header>
    );
  }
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
              Sign in
            </a>
          </span>
          <Link href={START_HREF} className="btn pri">
            Start free
          </Link>
          <MobileMenu tone="day" current={current} />
        </div>
      </div>
    </header>
  );
}
