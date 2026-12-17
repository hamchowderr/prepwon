import { AppHeader } from "@/components/app/app-header";
import { AppSidebar } from "@/components/app/app-sidebar";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { requireOrg } from "@/lib/server/session";

export const dynamic = "force-dynamic";

/** The signed-in app: one sidebar (pages, then today's calls) and the page. */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { user, org } = await requireOrg();
  return (
    <SidebarProvider>
      <AppSidebar
        user={{ name: user.name, email: user.email }}
        org={{ name: org.name, website: org.website, role: org.role }}
      />
      <SidebarInset id="main" className="min-w-0 bg-pw-bg">
        <AppHeader />
        {children}
      </SidebarInset>
    </SidebarProvider>
  );
}
