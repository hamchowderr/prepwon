"use client";

import Link from "next/link";
import { ChevronRight, Menu, X } from "lucide-react";
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { MAIN_NAV, SIGN_IN_HREF, START_HREF, isCurrent } from "@/lib/site";
import { cn } from "@/lib/utils";
import { Logo, type Tone } from "./logo";

/** One line under each menu link, keyed by its href. */
export const MENU_NOTES: Record<string, string> = {
  "/product": "Research, the live co-pilot and the follow-up",
  "/who-its-for": "Agencies, founders, sales teams and advisors",
  "/integrations": "Calendar, meetings, CRM and messages",
  "/pricing": "Plans and what each one includes",
};

/**
 * The menu button shown under 760px. It opens a full-screen menu that keeps the
 * header in place (logo left, close where the menu button was), the links as
 * full-width rows, and Sign in and Start free side by side at the bottom.
 */
export function MobileMenu({ tone, current }: { tone: Tone; current: string }) {
  const night = tone === "night";
  const line = night ? "border-[rgba(241,236,246,.10)]" : "border-[#d9d4e6]";
  const muted = night ? "text-[#9a96aa]" : "text-[#5e5c6e]";
  const iconButton = cn(
    "show-sm cursor-pointer [font:inherit]",
    night ? "b bg min-h-[44px] min-w-[44px] p-0" : "btn sec min-w-[44px] p-[0_12px]",
  );
  return (
    <Sheet>
      <SheetTrigger asChild>
        <button type="button" aria-label="Open menu" className={iconButton}>
          <Menu aria-hidden="true" className="size-5" />
        </button>
      </SheetTrigger>
      <SheetContent
        side="top"
        showCloseButton={false}
        onOpenAutoFocus={(event) => event.preventDefault()}
        className={cn(
          "h-dvh gap-0 border-0 shadow-none",
          night ? "night bg-[#0e0f1c] text-[#f3efe7]" : "day bg-[#fbf6ee] text-[#1e2033]",
        )}
      >
        <SheetTitle className="sr">Menu</SheetTitle>
        <SheetDescription className="sr">Pages, sign in and start free</SheetDescription>
        <div className={night ? "px-[20px] pt-[18px]" : cn("border-b px-[20px]", line)}>
          <div
            className={cn(
              "flex min-h-[60px] items-center justify-between",
              night &&
                "rounded-[16px] [border:1px_solid_rgba(241,236,246,.10)] bg-[rgba(22,23,42,.6)] p-[0_10px_0_18px]",
              !night && "min-h-[72px]",
            )}
          >
            <SheetClose asChild>
              <Logo tone={tone} />
            </SheetClose>
            <SheetClose asChild>
              <button type="button" aria-label="Close menu" className={iconButton}>
                <X aria-hidden="true" className="size-5" />
              </button>
            </SheetClose>
          </div>
        </div>
        <nav aria-label="Mobile" className="flex flex-1 flex-col px-[20px] pt-[12px]">
          <ul className="m-0 list-none p-0">
            {MAIN_NAV.map((link) => {
              const here = isCurrent(link.href, current);
              return (
                <li key={link.href} className={cn("border-b", line)}>
                  <SheetClose asChild>
                    <Link
                      href={link.href}
                      aria-current={here ? "page" : undefined}
                      className="flex items-center gap-[12px] py-[18px] no-underline"
                    >
                      <span className="flex min-w-0 flex-1 flex-col gap-[4px]">
                        <span className="flex items-center gap-[8px] text-[20px] font-semibold tracking-[-0.02em] text-current">
                          {link.label}
                          {here && <i aria-hidden="true" className="h-[6px] w-[6px] rounded-full bg-[#f2b89a]" />}
                        </span>
                        <span className={cn("text-[14px]", muted)}>{MENU_NOTES[link.href]}</span>
                      </span>
                      <ChevronRight aria-hidden="true" className={cn("size-5 flex-none", muted)} />
                    </Link>
                  </SheetClose>
                </li>
              );
            })}
          </ul>
          <div className="mt-auto grid grid-cols-2 gap-[10px] pt-[24px] pb-[max(24px,env(safe-area-inset-bottom))]">
            <SheetClose asChild>
              <a href={SIGN_IN_HREF} className={night ? "b bg" : "btn sec justify-center"}>
                Sign in
              </a>
            </SheetClose>
            <SheetClose asChild>
              <Link href={START_HREF} className={night ? "b bp text-[#1e2033]" : "btn pri justify-center"}>
                Start free
              </Link>
            </SheetClose>
          </div>
        </nav>
      </SheetContent>
    </Sheet>
  );
}
