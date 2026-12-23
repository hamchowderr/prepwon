import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PracticeReviewScreen } from "@/components/app/practice-review-screen";
import { practiceAgain } from "@/lib/practice";
import { practiceCall } from "@/lib/server/practice";
import { services } from "@/lib/server/services";
import { requireOrg } from "@/lib/server/session";

export const metadata: Metadata = { title: "Practice Review" };
export const dynamic = "force-dynamic";

/** What a rep found and missed on a practice call with no booking: theirs, or anyone's for an owner. */
export default async function PracticeIndustryReviewPage({
  params,
  searchParams,
}: {
  params: Promise<{ practiceId: string }>;
  searchParams: Promise<{ rerun?: string }>;
}) {
  const { practiceId } = await params;
  const { rerun } = await searchParams;
  const { user, org } = await requireOrg();
  const { control } = await services();
  const practice = await practiceCall(await control.openOrgDb(org.id), practiceId, { userId: user.id, owner: org.role === "owner" });
  if (!practice || practice.bookingId !== null) notFound();
  const { name, industry } = practice.owner;
  return (
    <PracticeReviewScreen
      practice={practice}
      who={[name, industry].filter(Boolean).join(" · ") || "Practice Owner"}
      back={{ href: "/app/practice", label: "Back To Practice" }}
      again={practiceAgain(practice.owner)}
      under="industry"
      rerun={rerun}
    />
  );
}
