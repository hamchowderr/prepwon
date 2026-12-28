"use client";

import { Moon, Palette, Sun } from "lucide-react";
import { usePathname } from "next/navigation";
import { useAppearance } from "@/components/app/appearance";
import { CustomizePanel } from "@/components/app/customizer";
import { Separator } from "@/components/ui/separator";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { pageTitle } from "./nav";
import { NoticesBell } from "./notices-bell";

const iconButton =
  "flex size-9 cursor-pointer items-center justify-center rounded-pw-8 border-0 bg-transparent text-pw-ink2 hover:bg-pw-hl hover:text-pw-ink";

/** The page title, then the notices, light or dark, and the Customize panel on the right. */
export function AppHeader({ orgId }: { orgId: string }) {
  const title = pageTitle(usePathname());
  const { appearance, update, customizing, setCustomizing } = useAppearance();
  const dark = appearance.mode === "dark";
  return (
    <header className="sticky top-0 z-10 flex h-12 shrink-0 items-center gap-2 border-b border-pw-line bg-pw-bg/95 px-3 backdrop-blur">
      <SidebarTrigger className="-ml-1 size-9" aria-label="Show or hide the sidebar" />
      <Separator orientation="vertical" className="mr-1 data-[orientation=vertical]:h-4" />
      <span className="min-w-0 truncate text-sm font-semibold text-pw-ink2">{title ?? "Prepwon"}</span>
      <div className="ml-auto flex items-center gap-1">
        <NoticesBell key={orgId} className={iconButton} />
        <button
          type="button"
          className={iconButton}
          aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
          onClick={() => update({ mode: dark ? "light" : "dark" })}
        >
          {dark ? <Sun className="size-4" aria-hidden="true" /> : <Moon className="size-4" aria-hidden="true" />}
        </button>
        <button type="button" className={iconButton} aria-label="Customize" onClick={() => setCustomizing(true)}>
          <Palette className="size-4" aria-hidden="true" />
        </button>
      </div>
      <CustomizePanel open={customizing} onOpenChange={setCustomizing} />
    </header>
  );
}
