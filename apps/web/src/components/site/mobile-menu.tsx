"use client";

import Link from "next/link";
import { Menu } from "lucide-react";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { MAIN_NAV, SIGN_IN_HREF, START_HREF, isCurrent } from "@/lib/site";
import { cn } from "@/lib/utils";
import type { Tone } from "./logo";

/** The menu button shown under 760px; opens the main links in a side sheet. */
export function MobileMenu({ tone, current }: { tone: Tone; current: string }) {
  const night = tone === "night";
  return (
    <Sheet>
      <SheetTrigger asChild>
        <button
          type="button"
          aria-label="Open menu"
          className={cn(
            "show-sm cursor-pointer [font:inherit]",
            night ? "b bg min-h-[44px] min-w-[44px] p-0" : "btn sec min-w-[44px] p-[0_12px]",
          )}
        >
          <Menu aria-hidden="true" className="size-5" />
        </button>
      </SheetTrigger>
      <SheetContent
        side="right"
        className={cn(
          "w-[300px] border-l",
          night
            ? "night border-[rgba(241,236,246,.10)] bg-[#16172a] text-[#f3efe7]"
            : "day border-[#d9d4e6] bg-[#fbf6ee]",
        )}
      >
        <SheetHeader>
          <SheetTitle className={night ? "text-[#f3efe7]" : "text-[#1e2033]"}>Menu</SheetTitle>
        </SheetHeader>
        <nav aria-label="Mobile" className="flex flex-col gap-1 px-4">
          {MAIN_NAV.map((link) => (
            <SheetClose asChild key={link.href}>
              <Link
                href={link.href}
                aria-current={isCurrent(link.href, current) ? "page" : undefined}
                className={cn(
                  "rounded-md px-3 py-3 text-[17px] font-semibold no-underline",
                  night ? "text-[#f3efe7] hover:bg-white/5" : "text-[#1e2033] hover:bg-[#e9e2f2]",
                )}
              >
                {link.label}
              </Link>
            </SheetClose>
          ))}
          <SheetClose asChild>
            <a
              href={SIGN_IN_HREF}
              className={cn(
                "rounded-md px-3 py-3 text-[17px] font-semibold no-underline",
                night ? "text-[#f3efe7] hover:bg-white/5" : "text-[#1e2033] hover:bg-[#e9e2f2]",
              )}
            >
              Sign in
            </a>
          </SheetClose>
          <SheetClose asChild>
            <Link href={START_HREF} className={cn("mt-3", night ? "b bp text-[#1e2033]" : "btn pri")}>
              Start free
            </Link>
          </SheetClose>
        </nav>
      </SheetContent>
    </Sheet>
  );
}
