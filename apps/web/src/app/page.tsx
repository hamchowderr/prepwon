import { Brief } from "@/components/home/brief";
import { Closing } from "@/components/home/closing";
import { HomeFaq } from "@/components/home/faq";
import { Formula } from "@/components/home/formula";
import { Hero, HeroBackdrop } from "@/components/home/hero";
import { IndustryRadios } from "@/components/home/picker";
import { Playbooks } from "@/components/home/playbooks";
import { Screens } from "@/components/home/screens";
import { Story } from "@/components/home/story";
import { Tools } from "@/components/home/tools";
import { SiteShell } from "@/components/site/shell";

export default function HomePage() {
  return (
    <SiteShell
      tone="night"
      current="/"
      before={
        <>
          <IndustryRadios />
          <HeroBackdrop />
        </>
      }
    >
      <Hero />
      <Story />
      <Brief />
      <Formula />
      <Screens />
      <Playbooks />
      <Tools />
      <HomeFaq />
      <Closing />
    </SiteShell>
  );
}
