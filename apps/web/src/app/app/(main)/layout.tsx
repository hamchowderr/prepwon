import { cookies } from "next/headers";
import { AppHeader } from "@/components/app/app-header";
import { AppSidebar } from "@/components/app/app-sidebar";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { isAdmin } from "@/lib/server/beta-admin";
import { services } from "@/lib/server/services";
import { requireOrg } from "@/lib/server/session";

export const dynamic = "force-dynamic";

/** The signed-in app: the inset sidebar (pages, company, account menu) and the page in its panel. */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { user, org, orgs } = await requireOrg();
  // The sidebar saves open or collapsed in this cookie; drawing it the same way first avoids a jump.
  const defaultOpen = (await cookies()).get("sidebar_state")?.value !== "false";
  const { config } = await services();
  return (
    <SidebarProvider defaultOpen={defaultOpen}>
      <AppSidebar
        user={{ name: user.name, email: user.email }}
        org={{ id: org.id, name: org.name, website: org.website, role: org.role }}
        orgs={orgs.map((o) => ({ id: o.id, name: o.name, website: o.website, role: o.role }))}
        admin={isAdmin(config.adminEmails, user.email)}
      />
      <SidebarInset id="main" className="min-w-0 bg-pw-bg">
        <AppHeader orgId={org.id} />
        {children}
      </SidebarInset>
    </SidebarProvider>
  );
}
