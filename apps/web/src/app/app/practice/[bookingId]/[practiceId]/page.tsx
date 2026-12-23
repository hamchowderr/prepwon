import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PracticeReviewScreen } from "@/components/app/practice-review-screen";
import { bookedCall } from "@/lib/server/calls";
import { practiceCall } from "@/lib/server/practice";
import { services } from "@/lib/server/services";
import { requireOrg } from "@/lib/server/session";

export const metadata: Metadata = { title: "Practice Review" };
export const dynamic = "force-dynamic";

/** What a rep found and missed on one practice call: theirs, or anyone's for an owner. */
export default async function PracticeReviewPage({
  params,
  searchParams,
}: {
  params: Promise<{ bookingId: string; practiceId: string }>;
  searchParams: Promise<{ rerun?: string }>;
}) {
  const { bookingId, practiceId } = await params;
  const { rerun } = await searchParams;
  const { user, org } = await requireOrg();
  const { control } = await services();
  const db = await control.openOrgDb(org.id);
  const [call, practice] = await Promise.all([bookedCall(db, bookingId), practiceCall(db, practiceId, { userId: user.id, owner: org.role === "owner" })]);
  if (!call || practice?.bookingId !== bookingId) notFound();
  return (
    <PracticeReviewScreen
      practice={practice}
      who={call.prospect.name}
      back={{ href: `/app/report/${bookingId}`, label: "Back To The Report" }}
      again={`/app/practice/${bookingId}`}
      under={bookingId}
      rerun={rerun}
    />
  );
}
