"use client";

import { ChevronDown, FileText, Layers, Network, PhoneCall, Route, Users, Workflow, Wrench } from "lucide-react";
import { motion, useMotionValueEvent, useScroll } from "motion/react";
import Link from "next/link";
import { NavigationMenu } from "radix-ui";
import { useState } from "react";
import { TOOLS, type Tool } from "@/lib/integrations";
import { SIGN_IN_HREF, START_HREF, isCurrent } from "@/lib/site";
import { cn } from "@/lib/utils";
import { Logo } from "./logo";
import { MobileMenu } from "./mobile-menu";

type Entry = { href: string; title: string; line: string; Icon?: typeof Route; tools?: Tool[] };
type Menu = { href: string; label: string; entries: Entry[]; cols: 1 | 2 };

/** The three menus and what each opens. */
export const MENUS: Menu[] = [
  {
    href: "/product",
    label: "Product",
    cols: 1,
    entries: [
      { href: "/product", title: "How It Works", line: "From a booking to a better sales call", Icon: Route },
      { href: "/product#report", title: "The Pre-Call Report", line: "What you know before you say hello", Icon: FileText },
      { href: "/#playbooks", title: "Playbooks", line: "Your services and prices, shared by every rep", Icon: Layers },
    ],
  },
  {
    href: "/who-its-for",
    label: "Who It's For",
    cols: 1,
    entries: [
      { href: "/who-its-for#agencies", title: "Automation Agencies", line: "Every rep sells from one menu", Icon: Workflow },
      { href: "/who-its-for#ai-automation", title: "AI Automation Agencies", line: "Find the gap, then pick the fix", Icon: Network },
      { href: "/who-its-for#voice", title: "Voice AI Agencies", line: "Scope the agent before the demo", Icon: PhoneCall },
      { href: "/who-its-for#solo", title: "Solo Builders", line: "Homework done before every call", Icon: Wrench },
      { href: "/who-its-for#teams", title: "Agency Sales Teams", line: "The same good call from every closer", Icon: Users },
    ],
  },
  {
    href: "/integrations",
    label: "Integrations",
    cols: 2,
    entries: [
      { href: "/integrations#all-tools", title: "Calendars", line: "Sees each booked call", tools: [TOOLS.googleCalendar, TOOLS.outlookCalendar] },
      { href: "/integrations#all-tools", title: "Meeting Apps", line: "The notetaker joins", tools: [TOOLS.zoom, TOOLS.googleMeet, TOOLS.teams, TOOLS.webex] },
      { href: "/integrations#all-tools", title: "CRMs", line: "Notes go to the contact", tools: [TOOLS.gohighlevel, TOOLS.hubspot, TOOLS.salesforce, TOOLS.fluentcrm] },
      { href: "/integrations#all-tools", title: "Team Chat", line: "Reports and summaries", tools: [TOOLS.slack, TOOLS.teams, TOOLS.telegram] },
    ],
  },
];

function EntryLink({ entry }: { entry: Entry }) {
  return (
    <NavigationMenu.Link asChild>
      <Link
        href={entry.href}
        className="group flex items-start gap-[12px] rounded-[12px] p-[12px] no-underline transition-colors duration-200 hover:bg-[rgba(241,236,246,.05)]"
      >
        {entry.Icon ? (
          <span className="flex size-[36px] flex-none items-center justify-center rounded-[10px] [border:1px_solid_rgba(241,236,246,.08)] bg-[rgba(242,184,154,.10)] text-[#f2b89a] transition-colors group-hover:bg-[rgba(242,184,154,.18)]">
            <entry.Icon aria-hidden="true" className="size-[17px]" strokeWidth={1.75} />
          </span>
        ) : null}
        <span className="flex min-w-0 flex-col gap-[3px]">
          <span className="text-[14.5px] font-semibold text-[#f3efe7]">{entry.title}</span>
          <span className="text-[13px] leading-[1.4] text-[#9a96aa]">{entry.line}</span>
          {entry.tools ? (
            <span className="mt-[6px] flex gap-[6px]">
              {entry.tools.map((t) => (
                <span key={t.name} className="flex size-[24px] items-center justify-center rounded-[6px] bg-[#fffefa]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={t.logo} alt={t.name} width={14} height={14} className="object-contain" />
                </span>
              ))}
            </span>
          ) : null}
        </span>
      </Link>
    </NavigationMenu.Link>
  );
}

/**
 * The marketing header on wide screens: logo, three menus that open one shared
 * panel, Sign In and Start Free. It sits flat at the top of the page and turns
 * into a narrower floating bar once the page scrolls. Phones get MobileMenu.
 */
export function NightNav({ current }: { current: string }) {
  const { scrollY } = useScroll();
  const [scrolled, setScrolled] = useState(false);
  const [hovered, setHovered] = useState<string | null>(null);
  useMotionValueEvent(scrollY, "change", (y) => setScrolled(y > 40));

  return (
    <header className="sticky top-0 z-50 pt-[18px]">
      <div className="w">
        <motion.div
          initial={false}
          animate={{ maxWidth: scrolled ? 920 : 1160, y: scrolled ? 4 : 0 }}
          transition={{ type: "spring", stiffness: 220, damping: 32 }}
          className={cn(
            "mx-auto flex min-h-[60px] items-center gap-[16px] rounded-[18px] p-[0_10px_0_18px] transition-[background-color,border-color,box-shadow] duration-300",
            "[border:1px_solid_transparent]",
            scrolled
              ? "[border-color:rgba(241,236,246,.12)] bg-[rgba(16,17,32,.78)] [box-shadow:0_24px_60px_-28px_rgba(0,0,0,.9),inset_0_1px_0_rgba(255,255,255,.06)] [backdrop-filter:blur(16px)]"
              : "bg-transparent",
          )}
        >
          <div className="flex flex-1 basis-0">
            <Logo tone="night" />
          </div>
          <NavigationMenu.Root aria-label="Main" className="hide-sm relative" delayDuration={80}>
            <NavigationMenu.List className="m-0 flex list-none items-center gap-[2px] p-0" onMouseLeave={() => setHovered(null)}>
              {MENUS.map((menu) => {
                const here = isCurrent(menu.href, current);
                return (
                  <NavigationMenu.Item key={menu.href} value={menu.href}>
                    <NavigationMenu.Trigger
                      onMouseEnter={() => setHovered(menu.href)}
                      onFocus={() => setHovered(menu.href)}
                      aria-current={here ? "page" : undefined}
                      className={cn(
                        "group relative flex cursor-pointer items-center gap-[6px] rounded-full border-0 bg-transparent p-[9px_15px] text-[14px] font-medium [font-family:inherit] transition-colors duration-200",
                        here ? "text-[#f3efe7]" : "text-[#a9a5b8] hover:text-[#f3efe7] data-[state=open]:text-[#f3efe7]",
                      )}
                    >
                      {hovered === menu.href ? (
                        <motion.span
                          layoutId="nav-hover"
                          transition={{ type: "spring", stiffness: 380, damping: 32 }}
                          className="absolute inset-0 rounded-full bg-[rgba(241,236,246,.07)]"
                        />
                      ) : null}
                      <span className="relative">{menu.label}</span>
                      <ChevronDown
                        aria-hidden="true"
                        className="relative size-[14px] opacity-70 transition-transform duration-200 group-data-[state=open]:rotate-180"
                      />
                      {here ? (
                        <span className="absolute bottom-[2px] left-1/2 size-[4px] -translate-x-1/2 rounded-full bg-[#f2b89a]" />
                      ) : null}
                    </NavigationMenu.Trigger>
                    <NavigationMenu.Content className="nav-content absolute top-0 left-0 w-max p-[10px]">
                      <div className={cn("grid gap-[2px]", menu.cols === 2 ? "w-[560px] grid-cols-2" : "w-[360px] grid-cols-1")}>
                        {menu.entries.map((entry) => (
                          <EntryLink key={entry.title} entry={entry} />
                        ))}
                      </div>
                      <NavigationMenu.Link asChild>
                        <Link
                          href={menu.href}
                          className="mt-[6px] flex items-center justify-between rounded-[12px] bg-[rgba(241,236,246,.04)] p-[11px_14px] text-[13.5px] font-semibold text-[#f2b89a] no-underline hover:bg-[rgba(241,236,246,.07)]"
                        >
                          {menu.href === "/product" ? "See How It Works" : `See ${menu.label}`}
                          <span aria-hidden="true">→</span>
                        </Link>
                      </NavigationMenu.Link>
                    </NavigationMenu.Content>
                  </NavigationMenu.Item>
                );
              })}
            </NavigationMenu.List>
            <div className="absolute top-full left-1/2 flex -translate-x-1/2 justify-center pt-[12px]">
              <NavigationMenu.Viewport className="nav-viewport relative h-[var(--radix-navigation-menu-viewport-height)] w-[var(--radix-navigation-menu-viewport-width)] origin-top overflow-hidden rounded-[18px] [border:1px_solid_rgba(241,236,246,.12)] bg-[rgba(18,19,36,.96)] [box-shadow:0_40px_90px_-30px_rgba(0,0,0,.95),inset_0_1px_0_rgba(255,255,255,.06)] [backdrop-filter:blur(18px)] transition-[width,height] duration-300" />
            </div>
          </NavigationMenu.Root>
          <div className="nl flex flex-1 basis-0 items-center justify-end gap-[6px]">
            <a href={SIGN_IN_HREF} className="hide-sm rounded-full p-[9px_14px]! hover:bg-[rgba(241,236,246,.06)]">
              Sign In
            </a>
            <Link href={START_HREF} className="b bp min-h-[42px] p-[0_18px] text-[#1e2033]">
              Start Free
            </Link>
            <MobileMenu tone="night" current={current} />
          </div>
        </motion.div>
      </div>
    </header>
  );
}
