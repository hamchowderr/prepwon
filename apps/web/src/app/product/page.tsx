import type { Metadata } from "next";
import { Brief } from "@/components/home/brief";
import { Closing } from "@/components/home/closing";
import { HeroBackdrop } from "@/components/home/hero";
import { IndustryRadios } from "@/components/home/picker";
import { Tools } from "@/components/home/tools";
import { Principles, ProcessHero, ProcessStory } from "@/components/product/process";
import { SiteShell } from "@/components/site/shell";

export const metadata: Metadata = {
  title: "How It Works",
  description:
    "When a prospect books with you, prepwon looks into the business and the problems its industry usually has, then hands you a pre-call report with the questions worth asking.",
};

export default function Page() {
  return (
    <SiteShell
      tone="night"
      current="/product"
      before={
        <>
          <IndustryRadios />
          <HeroBackdrop />
        </>
      }
    >
      <ProcessHero />
      <ProcessStory />
      <Brief />
      <Principles />
      <Tools />
      <Closing secondary={{ href: "/who-its-for", label: "See Who It's For" }} />
    </SiteShell>
  );
}
