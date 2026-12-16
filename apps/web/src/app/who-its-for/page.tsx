import type { Metadata } from "next";
import { AudienceCards, AudienceHero, AudienceStory, GapFirst, OwnCalls } from "@/components/audiences/audiences";
import { Closing } from "@/components/home/closing";
import { HeroBackdrop } from "@/components/home/hero";
import { IndustryRadios } from "@/components/home/picker";
import { SiteShell } from "@/components/site/shell";

export const metadata: Metadata = {
  title: "Who It's For",
  description:
    "For automation and AI agencies: automation agencies, AI automation agencies, voice AI agencies, solo builders and agency sales teams.",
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
      <GapFirst />
      <AudienceCards />
      <OwnCalls />
      <Closing secondary={{ href: "/integrations", label: "See Integrations" }} />
    </SiteShell>
  );
}
