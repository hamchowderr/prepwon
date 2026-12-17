import { AppHeader } from "@/components/app/app-header";
import { AppSidebar } from "@/components/app/app-sidebar";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { bookedCalls } from "@/lib/server/calls";
import { services } from "@/lib/server/services";
import { requireOrg } from "@/lib/server/session";

export const dynamic = "force-dynamic";

/** The signed-in app: one sidebar (pages, then today's calls) and the page. */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { user, org } = await requireOrg();
  const { control } = await services();
  const { upcoming, past } = await bookedCalls(await control.openOrgDb(org.id), new Date(), 5);
  const calls = upcoming.length || past.length ? upcoming.map((c) => ({ bookingId: c.bookingId, name: c.report?.content?.company.name || c.prospect.name, startsAt: c.startsAt })) : null;
  return (
    <SidebarProvider>
      <AppSidebar
        user={{ name: user.name, email: user.email }}
        org={{ name: org.name, website: org.website, role: org.role }}
        calls={calls}
      />
      <SidebarInset id="main" className="min-w-0 bg-pw-bg">
        <AppHeader />
        {children}
      </SidebarInset>
    </SidebarProvider>
  );
}
