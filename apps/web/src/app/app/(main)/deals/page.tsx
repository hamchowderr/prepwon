import { NO_PLAYBOOK, STAGE_NAMES, tallyDeals, winRatesByPlaybook } from "@prepwon/domain";
import type { Metadata } from "next";
import Link from "next/link";
import { LocalTime } from "@/components/app/local-time";
import { Chip, PageTitle, Panel, PanelHead, SampleNote, secondaryAction } from "@/components/app/parts";
import { hasBookings } from "@/lib/server/calls";
import { type Deal, listDeals } from "@/lib/server/deals";
import { SAMPLE_DEALS } from "@/lib/sample-deals";
import { services } from "@/lib/server/services";
import { requireOrg } from "@/lib/server/session";

export const metadata: Metadata = { title: "Deals" };
export const dynamic = "force-dynamic";

const money = (n: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(Math.round(n));
const percent = (r: number | null) => (r === null ? "–" : `${Math.round(r * 100)}%`);
const tone = (d: Deal) => (d.stage === "won" ? "good" : d.stage === "lost" ? "warn" : "accent");

function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-1 rounded-[14px] border border-pw-line bg-pw-surface p-4">
      <span className="text-xs font-bold whitespace-nowrap text-pw-ink3">{label}</span>
      <span className="font-serif text-[2rem] leading-none font-medium text-pw-ink tabular-nums">{value}</span>
      {note && <span className="truncate text-xs text-pw-ink2">{note}</span>}
    </div>
  );
}

/**
 * Every call's outcome, the win rate, and the win rate of each playbook. The
 * sample shows only before the org's first booking; after it, an empty state
 * until the first outcome is saved.
 */
export default async function DealsPage() {
  const { org } = await requireOrg();
  const { control } = await services();
  const db = await control.openOrgDb(org.id);
  const [deals, booked] = await Promise.all([listDeals(db), hasBookings(db)]);
  const sample = deals.length === 0 && !booked;
  return (
    <div className="flex flex-col gap-5 px-5 py-6 sm:px-8">
      <PageTitle title="Deals" lede="How each call ended, and which playbooks close." />
      {sample && <SampleNote>Sample deals show how this screen works. After a call, save how it went on its report and your own deals replace these.</SampleNote>}
      {deals.length === 0 && booked ? <NoDeals /> : <DealsBoard deals={sample ? SAMPLE_DEALS : deals} linked={!sample} />}
    </div>
  );
}

function NoDeals() {
  return (
    <Panel>
      <div className="flex flex-col items-start gap-3 p-5">
        <p className="m-0 text-[0.9375rem] font-semibold text-pw-ink">No Deals Yet</p>
        <p className="m-0 max-w-[40rem] text-sm text-pw-ink2">
          After a call, open its report and save how it went: won, lost or a next step. Win rates by playbook start from there.
        </p>
        <Link href="/app/calls" className={secondaryAction}>
          Open Your Calls
        </Link>
      </div>
    </Panel>
  );
}

function DealsBoard({ deals, linked }: { deals: Deal[]; linked: boolean }) {
  const tally = tallyDeals(deals);
  const playbooks = winRatesByPlaybook(deals);
  return (
    <>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Win Rate" value={percent(tally.rate)} note={`${tally.won + tally.lost} decided`} />
        <Stat label="Won" value={String(tally.won)} note={tally.wonValue > 0 ? money(tally.wonValue) : undefined} />
        <Stat label="Lost" value={String(tally.lost)} />
        <Stat label="Next Step" value={String(tally.open)} note="Still open" />
      </div>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <Panel className="min-w-0">
          <PanelHead title="Every Deal" aside={`${deals.length}`} />
          <ul className="m-0 list-none px-5 pb-2">
            {deals.map((d) => (
              <li key={d.bookingId} className="border-t border-pw-line first:border-t-0">
                {linked ? (
                  <Link href={`/app/report/${d.bookingId}`} className="flex flex-col gap-1.5 py-3 no-underline">
                    <DealRow d={d} />
                  </Link>
                ) : (
                  <div className="flex flex-col gap-1.5 py-3">
                    <DealRow d={d} />
                  </div>
                )}
              </li>
            ))}
          </ul>
        </Panel>

        <Panel className="self-start">
          <PanelHead title="Win Rate By Playbook" />
          <ul className="m-0 list-none px-5 pb-2">
            {playbooks.map((p) => (
              <li key={p.playbook} className="flex items-center justify-between gap-3 border-t border-pw-line py-2.5 first:border-t-0">
                <span className="min-w-0 leading-tight">
                  <span className="block truncate text-sm font-semibold text-pw-ink">{p.playbook}</span>
                  <span className="block text-xs text-pw-ink3">
                    {p.won} won · {p.lost} lost · {p.open} open
                  </span>
                </span>
                <span className="font-serif text-xl text-pw-ink tabular-nums">{percent(p.rate)}</span>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    </>
  );
}

function DealRow({ d }: { d: Deal }) {
  return (
    <>
      <span className="flex items-start justify-between gap-3">
        <span className="min-w-0 leading-tight">
          <span className="block truncate text-[0.9375rem] font-semibold text-pw-ink">{d.company}</span>
          <span className="block truncate text-xs text-pw-ink3">
            {d.prospect} · {d.playbook ?? NO_PLAYBOOK} · <LocalTime iso={d.updatedAt} />
          </span>
        </span>
        <span className="flex flex-none flex-col items-end gap-1">
          <Chip tone={tone(d)}>{STAGE_NAMES[d.stage]}</Chip>
          {d.value !== null && <span className="text-xs text-pw-ink2 tabular-nums">{money(d.value)}</span>}
        </span>
      </span>
      {(d.reason || d.nextStep) && (
        <span className="text-sm break-words text-pw-ink2">
          {d.reason ?? `Next: ${d.nextStep}`}
          {d.reason && d.nextStep && <> · Next: {d.nextStep}</>}
        </span>
      )}
    </>
  );
}
