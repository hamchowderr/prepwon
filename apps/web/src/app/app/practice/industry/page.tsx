import { industryQuestions, LEVERS, NUMBER_QUESTIONS } from "@prepwon/domain";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { PracticeClosed } from "@/components/app/practice-closed";
import { PracticeRoom } from "@/components/app/practice-room";
import { practiceChoice } from "@/lib/practice";
import { practiceState } from "@/lib/server/practice";
import { requireOrg } from "@/lib/server/session";

export const metadata: Metadata = { title: "Practice Call" };
export const dynamic = "force-dynamic";

/** A practice call with an owner made up from an industry, full screen with no sidebar. */
export default async function PracticeIndustryPage({ searchParams }: { searchParams: Promise<{ industry?: string; mood?: string }> }) {
  const { industry, mood } = await searchParams;
  const { org } = await requireOrg();
  const choice = practiceChoice(industry, mood);
  if (!choice) redirect("/app/practice");
  const back = { href: "/app/practice", label: "Back To Practice" };
  const { state, audio } = await practiceState(org.id, null, (await headers()).get("cookie"));
  if (state !== "ready") return <PracticeClosed back={back} />;
  return (
    <PracticeRoom
      audio={audio}
      start={{ url: "/api/practice", body: { industry: choice.industry.id, manner: choice.manner.id } }}
      back={back}
      reviews="/app/practice/industry"
      owner={choice.industry.name}
      business={`${choice.manner.mood} Owner`}
      questions={{
        title: `Questions For ${choice.industry.name}`,
        problemsTitle: "Problems To Look For",
        problems: industryQuestions(choice.industry.id),
        numbers: LEVERS.map((l) => NUMBER_QUESTIONS[l]),
      }}
    />
  );
}
