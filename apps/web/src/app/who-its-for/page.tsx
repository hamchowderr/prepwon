import type { Metadata } from "next";
import { AudienceCards, AudienceHero, AudienceStory, OwnCalls } from "@/components/audiences/audiences";
import { Closing } from "@/components/home/closing";
import { HeroBackdrop } from "@/components/home/hero";
import { IndustryRadios } from "@/components/home/picker";
import { SiteShell } from "@/components/site/shell";

export const metadata: Metadata = {
  title: "Who It's For",
  description:
    "For anyone whose next sale starts on a call: agencies and consultants, founder-led businesses, small sales teams, advisors and chambers.",
};

export default function WhoItsForPage() {
  return (
    <SiteShell
      tone="night"
      current="/who-its-for"
      before={
        <>
          <IndustryRadios />
          <HeroBackdrop />
        </>
      }
    >
      <AudienceHero />
      <AudienceStory />
      <AudienceCards />
      <OwnCalls />
      <Closing secondary={{ href: "/integrations", label: "See Integrations" }} />
    </SiteShell>
  );
}
