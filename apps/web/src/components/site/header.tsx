import Link from "next/link";
import { MAIN_NAV, SIGN_IN_HREF, START_HREF, isCurrent } from "@/lib/site";
import { cn } from "@/lib/utils";
import { Logo, type Tone } from "./logo";
import { MobileMenu } from "./mobile-menu";

/** Site header: Product, Who It's For, Integrations, Sign in, Start free; a menu button under 760px. */
export function SiteHeader({ tone, current }: { tone: Tone; current: string }) {
  if (tone === "night") {
    return (
      <header className="relative z-[2] pt-[18px]">
        <div className="w">
          <div className="grid min-h-[64px] grid-cols-[1fr_auto_1fr] items-center gap-[16px] rounded-[18px] [border:1px_solid_rgba(241,236,246,.10)] bg-[linear-gradient(180deg,rgba(30,32,56,.72),rgba(20,21,38,.6))] p-[0_10px_0_18px] [box-shadow:inset_0_1px_0_rgba(255,255,255,.05),0_20px_50px_-30px_rgba(0,0,0,.8)] [backdrop-filter:blur(14px)] max-[760px]:grid-cols-[1fr_auto]">
            <Logo tone="night" />
            <nav
              aria-label="Main"
              className="hide-sm flex items-center gap-[2px] rounded-full [border:1px_solid_rgba(241,236,246,.08)] bg-[rgba(10,11,22,.45)] p-[4px]"
            >
              {MAIN_NAV.map((link) => {
                const here = isCurrent(link.href, current);
                return (
                  <Link
                    key={link.href}
                    href={link.href}
                    aria-current={here ? "page" : undefined}
                    className={cn(
                      "rounded-full p-[8px_16px] text-[14px] font-medium whitespace-nowrap no-underline transition-colors duration-200",
                      here
                        ? "bg-[rgba(241,236,246,.09)] text-[#f3efe7]! [box-shadow:inset_0_1px_0_rgba(255,255,255,.08)]"
                        : "text-[#9a96aa]! hover:bg-[rgba(241,236,246,.05)] hover:text-[#f3efe7]!",
                    )}
                  >
                    {link.label}
                  </Link>
                );
              })}
            </nav>
            <div className="nl flex items-center justify-end gap-[8px]">
              <a href={SIGN_IN_HREF} className="hide-sm">
                Sign In
              </a>
              <Link href={START_HREF} className="b bp min-h-[42px] p-[0_18px] text-[#1e2033]">
                Start Free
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
