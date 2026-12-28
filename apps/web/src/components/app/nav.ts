import {
  CalendarDays,
  FileText,
  Handshake,
  House,
  type LucideIcon,
  Mic,
  Plug,
  Radio,
  SquareLibrary,
  Users,
  Video,
} from "lucide-react";

export interface NavItem {
  title: string;
  href: string;
  icon: LucideIcon;
}

/** The app's pages, in sidebar order. */
export const NAV: NavItem[] = [
  { title: "Home", href: "/app", icon: House },
  { title: "Calls", href: "/app/calls", icon: Video },
  { title: "Report", href: "/app/report", icon: FileText },
  { title: "Practice", href: "/app/practice", icon: Mic },
  { title: "Deals", href: "/app/deals", icon: Handshake },
  { title: "First Clients", href: "/app/first-clients", icon: Users },
  { title: "Calendar", href: "/app/calendar", icon: CalendarDays },
  { title: "Playbooks", href: "/app/playbooks", icon: SquareLibrary },
  { title: "Connections", href: "/app/connections", icon: Plug },
  { title: "Live Calls", href: "/app/live", icon: Radio },
];

/** Pages reached from the account menu, not the sidebar nav. */
const ACCOUNT_PAGES: { title: string; href: string }[] = [
  { title: "Settings", href: "/app/settings" },
  { title: "Beta Waitlist", href: "/app/admin/beta" },
];

/** The header's title for a path: its nav item, else its account page. */
export function pageTitle(pathname: string): string | undefined {
  return activeNav(pathname)?.title ?? ACCOUNT_PAGES.find((p) => pathname === p.href || pathname.startsWith(`${p.href}/`))?.title;
}

/** The nav item a path belongs to: exact for /app, by prefix for the rest. */
export function activeNav(pathname: string): NavItem | undefined {
  return NAV.find((item) =>
    item.href === "/app" ? pathname === "/app" || pathname === "/app/" : pathname === item.href || pathname.startsWith(`${item.href}/`),
  );
}

/** Two letters for an avatar, from a name or an email. */
export function initials(text: string): string {
  const name = text.includes("@") ? text.split("@")[0]!.replace(/[^a-z]/gi, "") : text;
  const words = name.trim().split(/[\s._-]+/).filter(Boolean);
  return (words.length > 1 ? words[0]![0]! + words[1]![0]! : (words[0] ?? "?").slice(0, 2)).toUpperCase();
}
