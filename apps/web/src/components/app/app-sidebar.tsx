"use client";

import { Check, ChevronsUpDown, LogOut, Settings } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, useTransition } from "react";
import { switchOrg } from "@/app/app/(main)/org-actions";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  useSidebar,
} from "@/components/ui/sidebar";
import { authClient } from "@/lib/auth-client";
import { TODAY } from "@/lib/sample";
import { LocalTime } from "./local-time";
import { activeNav, initials, NAV } from "./nav";

export interface ShellUser {
  name: string;
  email: string;
}
/** A coming-up booked call in the sidebar. */
export interface ShellCall {
  bookingId: string;
  name: string;
  startsAt: string | null;
}
export interface ShellOrg {
  id: string;
  name: string;
  website: string | null;
  role: string;
}


const roleLabel = (role: string) => (role === "owner" ? "Owner" : "Member");

/** `calls` is null until the org has any booking; the sidebar then shows the sample day. */
/** `orgs` lists every company the person belongs to; with more than one, the header switches between them. */
export function AppSidebar({
  user,
  org,
  orgs = [],
  calls = null,
}: {
  user: ShellUser;
  org: ShellOrg;
  orgs?: ShellOrg[];
  calls?: ShellCall[] | null;
}) {
  const pathname = usePathname();
  const active = activeNav(pathname);
  const { isMobile } = useSidebar();
  const [signingOut, setSigningOut] = useState(false);
  const [switching, startSwitch] = useTransition();

  function openOrg(id: string) {
    const form = new FormData();
    form.set("orgId", id);
    startSwitch(() => switchOrg(form));
  }

  const orgBadge = (
    <>
      <span className="flex aspect-square size-8 items-center justify-center rounded-[8px] bg-pw-accent font-serif text-base font-semibold text-pw-on-accent">
        {org.name.slice(0, 1).toUpperCase()}
      </span>
      <span className="grid flex-1 text-left leading-tight">
        <span className="truncate text-sm font-bold text-pw-ink">{org.name}</span>
        <span className="truncate text-xs text-pw-ink3">
          {org.website ?? "Your company"} · {roleLabel(org.role)}
        </span>
      </span>
    </>
  );

  async function signOut() {
    setSigningOut(true);
    await authClient.signOut();
    // A full load, so nothing from the signed-in app stays in memory.
    window.location.assign("/sign-in");
  }

  return (
    <Sidebar collapsible="icon" aria-label="App">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            {orgs.length > 1 ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <SidebarMenuButton
                    size="lg"
                    tooltip={org.name}
                    aria-label="Switch company"
                    disabled={switching}
                    className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
                  >
                    {orgBadge}
                    <ChevronsUpDown className="ml-auto size-4" />
                  </SidebarMenuButton>
                </DropdownMenuTrigger>
                <DropdownMenuContent className="min-w-56 rounded-lg" side={isMobile ? "bottom" : "right"} align="start" sideOffset={4}>
                  <DropdownMenuLabel className="text-xs text-pw-ink3">Your Companies</DropdownMenuLabel>
                  {orgs.map((o) => (
                    <DropdownMenuItem key={o.id} onSelect={() => o.id !== org.id && openOrg(o.id)}>
                      <span className="grid min-w-0 flex-1 leading-tight">
                        <span className="truncate text-sm font-semibold">{o.name}</span>
                        <span className="truncate text-xs text-pw-ink3">{roleLabel(o.role)}</span>
                      </span>
                      {o.id === org.id && <Check aria-label="Open now" />}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            ) : (
              <SidebarMenuButton size="lg" asChild tooltip={org.name}>
                <Link href="/app">{orgBadge}</Link>
              </SidebarMenuButton>
            )}
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarMenu>
            {NAV.map((item) => (
              <SidebarMenuItem key={item.href}>
                <SidebarMenuButton
                  asChild
                  isActive={active?.href === item.href}
                  tooltip={item.title}
                  className="h-9 text-[0.9375rem] data-[active=true]:font-bold"
                >
                  <Link href={item.href} aria-current={active?.href === item.href ? "page" : undefined}>
                    <item.icon />
                    <span>{item.title}</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
            ))}
          </SidebarMenu>
        </SidebarGroup>
        {calls ? (
          <SidebarGroup className="group-data-[collapsible=icon]:hidden">
            <SidebarGroupLabel className="text-xs text-pw-ink3">Coming Up</SidebarGroupLabel>
            {calls.length === 0 ? (
              <p className="m-0 px-2 text-xs text-pw-ink3">No calls booked.</p>
            ) : (
              <SidebarMenu>
                {calls.map((call) => (
                  <SidebarMenuItem key={call.bookingId}>
                    <SidebarMenuButton asChild className="h-auto items-start py-2" isActive={pathname === `/app/report/${call.bookingId}`}>
                      <Link href={`/app/report/${call.bookingId}`}>
                        <span className="grid leading-tight">
                          <span className="truncate text-sm font-semibold text-pw-ink">{call.name}</span>
                          <span className="truncate text-xs text-pw-ink3">{call.startsAt ? <LocalTime iso={call.startsAt} /> : "No time set"}</span>
                        </span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            )}
          </SidebarGroup>
        ) : (
          <SidebarGroup className="group-data-[collapsible=icon]:hidden">
            <SidebarGroupLabel className="text-xs text-pw-ink3">Today&apos;s calls · Sample</SidebarGroupLabel>
            <SidebarMenu>
              {TODAY.map((call, i) => (
                <SidebarMenuItem key={call.id}>
                  <SidebarMenuButton asChild className="h-auto items-start py-2" isActive={i === 0 && pathname === "/app"}>
                    <Link href={i === 0 ? "/app" : "/app/report"}>
                      <span className="w-10 flex-none pt-px font-mono text-xs text-pw-ink2">{call.time}</span>
                      <span className="grid leading-tight">
                        <span className="truncate text-sm font-semibold text-pw-ink">{call.business}</span>
                        <span className="truncate text-xs text-pw-ink3">{call.status}</span>
                      </span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroup>
        )}
      </SidebarContent>
      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <SidebarMenuButton
                  size="lg"
                  aria-label="Your account"
                  className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
                >
                  <span className="flex size-8 flex-none items-center justify-center rounded-full bg-pw-panel text-xs font-bold text-pw-ink">
                    {initials(user.name || user.email)}
                  </span>
                  <span className="grid flex-1 text-left leading-tight">
                    <span className="truncate text-sm font-semibold text-pw-ink">{user.name || user.email}</span>
                    {user.name && <span className="truncate text-xs text-pw-ink3">{user.email}</span>}
                  </span>
                  <ChevronsUpDown className="ml-auto size-4" />
                </SidebarMenuButton>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                className="min-w-56 rounded-lg"
                side={isMobile ? "bottom" : "right"}
                align="end"
                sideOffset={4}
              >
                <DropdownMenuLabel className="font-normal">
                  <span className="block truncate text-sm font-semibold">{user.name || "Signed in as"}</span>
                  <span className="block truncate text-xs text-pw-ink3">{user.email}</span>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                  <Link href="/app/settings">
                    <Settings />
                    Settings
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem disabled={signingOut} onSelect={() => void signOut()}>
                  <LogOut />
                  Sign out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
