"use client";

import { ChevronsUpDown, LogOut, Settings } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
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
import { activeNav, initials, NAV } from "./nav";

export interface ShellUser {
  name: string;
  email: string;
}
export interface ShellOrg {
  name: string;
  website: string | null;
  role: string;
}


const roleLabel = (role: string) => (role === "owner" ? "Owner" : "Member");

export function AppSidebar({ user, org }: { user: ShellUser; org: ShellOrg }) {
  const pathname = usePathname();
  const active = activeNav(pathname);
  const { isMobile } = useSidebar();
  const [signingOut, setSigningOut] = useState(false);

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
            <SidebarMenuButton size="lg" asChild tooltip={org.name}>
              <Link href="/app">
                <span className="flex aspect-square size-8 items-center justify-center rounded-[8px] bg-pw-accent font-serif text-base font-semibold text-pw-on-accent">
                  {org.name.slice(0, 1).toUpperCase()}
                </span>
                <span className="grid flex-1 text-left leading-tight">
                  <span className="truncate text-sm font-bold text-pw-ink">{org.name}</span>
                  <span className="truncate text-xs text-pw-ink3">
                    {org.website ?? "Your company"} · {roleLabel(org.role)}
                  </span>
                </span>
              </Link>
            </SidebarMenuButton>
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
        <SidebarGroup className="group-data-[collapsible=icon]:hidden">
          <SidebarGroupLabel className="text-xs text-pw-ink3">Today&apos;s calls · Sample</SidebarGroupLabel>
          <SidebarMenu>
            {TODAY.map((call, i) => (
              <SidebarMenuItem key={call.id}>
                <SidebarMenuButton asChild className="h-auto items-start py-2" isActive={i === 0 && pathname === "/app"}>
                  <Link href={i === 0 ? "/app" : "/app/brief"}>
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
