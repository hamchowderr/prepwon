import { type WhyBooked, whyBookedStore } from "@prepwon/db";
import { STAGE_NAMES } from "@prepwon/domain";
import type { Metadata } from "next";
import Link from "next/link";
import { LocalTime } from "@/components/app/local-time";
import { Pager } from "@/components/app/pager";
import { Chip, PageTitle, Panel, PanelHead, pageFrame, secondaryAction } from "@/components/app/parts";
import { pageOf } from "@/lib/paging";
import { services } from "@/lib/server/services";
import { requireOrg } from "@/lib/server/session";
import { STAGE_TONES } from "@/lib/stage";
import { EditReason } from "./edit-reason";

export const metadata: Metadata = { title: "Why People Book" };
export const dynamic = "force-dynamic";

/** What made each owner book, in their words, beside whether the call was a fit and was won. Everyone in the company sees the same list. */
export default async function WhyPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const query = await searchParams;
  const { org } = await requireOrg();
  const { control } = await services();
  const all = await whyBookedStore(await control.openOrgDb(org.id)).list();
  const { rows, ...page } = pageOf(all, query.page);
  return (
    <div className={pageFrame}>
      <PageTitle
        title="Why People Book"
        lede="What owners said made them book, and how each call ended."
        aside={
          <Link href="/app/deals" className={secondaryAction}>
            Back To Deals
          </Link>
        }
      />
      {all.length === 0 ? (
        <NothingYet />
      ) : (
        <Panel aria-labelledby="reasons-title">
          <PanelHead id="reasons-title" title="Their Reasons" aside={`${all.length}`} />
          <ul aria-label="Their Reasons" className="m-0 list-none px-4 pb-2 sm:px-5">
            {rows.map((r) => (
              <Reason key={r.bookingId} r={r} />
            ))}
          </ul>
          <Pager of={page} param="page" query={query} label="Their Reasons" />
        </Panel>
      )}
    </div>
  );
}

function NothingYet() {
  return (
    <Panel>
      <div className="flex flex-col items-start gap-3 p-5">
        <p className="m-0 text-[0.9375rem] font-semibold text-pw-ink">No Reasons Yet</p>
        <p className="m-0 max-w-[40rem] text-sm text-pw-ink2">Ask what made them book at the start of a call. Their answer shows here with how the call ended.</p>
        <Link href="/app/calls" className={secondaryAction}>
          Open Your Calls
        </Link>
      </div>
    </Panel>
  );
}

function Reason({ r }: { r: WhyBooked }) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t border-pw-line py-3 first:border-t-0">
      <div className="min-w-0 flex-1 basis-60">
        <p className="m-0 line-clamp-3 text-[0.9375rem] break-words text-pw-ink">{r.edited ? r.reason : `“${r.reason}”`}</p>
        <Link href={`/app/report/${r.bookingId}`} className="mt-1 block truncate text-sm text-pw-ink2 underline">
          {r.who}
          {r.at && (
            <>
              {" · "}
              <LocalTime iso={r.at} />
            </>
          )}
        </Link>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {r.stage && r.stage !== "not_fit" && r.stage !== "no_show" && <Chip>A Fit</Chip>}
        <Chip tone={r.stage && r.stage !== "open" ? STAGE_TONES[r.stage] : undefined}>{r.stage ? STAGE_NAMES[r.stage] : "No Outcome Yet"}</Chip>
        <EditReason bookingId={r.bookingId} who={r.who} reason={r.reason} />
      </div>
    </li>
  );
}
