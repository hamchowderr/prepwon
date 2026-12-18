import { AppHeader } from "@/components/app/app-header";
import { AppSidebar } from "@/components/app/app-sidebar";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { requireOrg } from "@/lib/server/session";

export const dynamic = "force-dynamic";

/** The signed-in app: the inset sidebar (pages, company, account menu) and the page in its panel. */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { user, org, orgs } = await requireOrg();
  return (
    <SidebarProvider>
      <AppSidebar
        user={{ name: user.name, email: user.email }}
        org={{ id: org.id, name: org.name, website: org.website, role: org.role }}
        orgs={orgs.map((o) => ({ id: o.id, name: o.name, website: o.website, role: o.role }))}
      />
      <SidebarInset id="main" className="min-w-0 bg-pw-bg">
        <AppHeader />
        {children}
      </SidebarInset>
    </SidebarProvider>
  );
}
