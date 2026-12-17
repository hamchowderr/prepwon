"use client";

import { usePathname } from "next/navigation";
import { Separator } from "@/components/ui/separator";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { activeNav } from "./nav";

export function AppHeader() {
  const item = activeNav(usePathname());
  return (
    <header className="sticky top-0 z-10 flex h-12 shrink-0 items-center gap-2 border-b border-pw-line bg-pw-bg/95 px-3 backdrop-blur">
      <SidebarTrigger className="-ml-1 size-9" aria-label="Show or hide the sidebar" />
      <Separator orientation="vertical" className="mr-1 data-[orientation=vertical]:h-4" />
      <span className="text-sm font-semibold text-pw-ink2">{item?.title ?? "Prepwon"}</span>
    </header>
  );
}
