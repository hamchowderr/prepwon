import type { Metadata } from "next";
import { Closing } from "@/components/home/closing";
import { HeroBackdrop } from "@/components/home/hero";
import { IndustryRadios } from "@/components/home/picker";
import { AllTools, IntegrationsHero, IntegrationsStory } from "@/components/integrations/integrations";
import { SiteShell } from "@/components/site/shell";

export const metadata: Metadata = {
  title: "Integrations",
  description: "prepwon works with your calendar, meeting apps, CRM and team chat.",
};

export default function IntegrationsPage() {
  return (
    <SiteShell
      tone="night"
      current="/integrations"
      before={
        <>
          <IndustryRadios />
          <HeroBackdrop />
        </>
      }
    >
      <IntegrationsHero />
      <IntegrationsStory />
      <AllTools />
      <Closing secondary={{ href: "/product", label: "See How It Works" }} />
    </SiteShell>
  );
}
