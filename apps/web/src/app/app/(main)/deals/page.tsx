import { NO_PLAYBOOK, amountsText, type CallCounts, countCalls, STAGE_NAMES, tallyDeals, winRatesByPlaybook } from "@prepwon/domain";
import type { Metadata } from "next";
import Link from "next/link";
import { LocalTime } from "@/components/app/local-time";
import { Pager } from "@/components/app/pager";
import { Chip, PageTitle, Panel, PanelHead, SampleNote, pageFrame, secondaryAction } from "@/components/app/parts";
import { pageOf } from "@/lib/paging";
import { callOutcomes, hasBookings } from "@/lib/server/calls";
import { type Deal, listDeals } from "@/lib/server/deals";
import { SAMPLE_DEALS } from "@/lib/sample-deals";
import { services } from "@/lib/server/services";
import { requireOrg } from "@/lib/server/session";
import { STAGE_TONES } from "@/lib/stage";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Deals" };
export const dynamic = "force-dynamic";

/** Playbooks shown at a time: with the counts above them, as tall as a page of deals beside them. */
const PLAYBOOKS_A_PAGE = 5;

type Query = { deals?: string; playbooks?: string; since?: string };

/** How far back the calls are counted. The first is the one shown until another is picked. */
const PERIODS = [
  { key: "30", name: "30 Days" },
  { key: "90", name: "90 Days" },
  { key: "all", name: "All Time" },
];

const percent = (r: number | null) => (r === null ? "–" : `${Math.round(r * 100)}%`);

function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-1 rounded-pw-14 border border-pw-line bg-pw-surface p-4">
      <span className="text-xs font-bold whitespace-nowrap text-pw-ink3">{label}</span>
      <span className="font-serif text-[2rem] leading-none font-medium text-pw-ink tabular-nums">{value}</span>
      {note && <span className="truncate text-xs text-pw-ink2">{note}</span>}
    </div>
  );
}

/**
 * Every call's outcome, the win rate, and the win rate of each playbook, on one
 * laptop screen: both lists come a page at a time. The
 * sample shows only before the org's first booking; after it, an empty state
 * until the first outcome is saved.
 */
export default async function DealsPage({ searchParams }: { searchParams: Promise<Query> }) {
  const query = await searchParams;
  const { user, org } = await requireOrg();
  const { control } = await services();
  const db = await control.openOrgDb(org.id);
  const period = PERIODS.find((p) => p.key === query.since) ?? PERIODS[0]!;
  const since = period.key === "all" ? null : new Date(Date.now() - Number(period.key) * 86_400_000);
  const owner = org.role === "owner";
  const [deals, booked, calls] = await Promise.all([listDeals(db), hasBookings(db), callOutcomes(db, { userId: user.id, owner }, since)]);
  const sample = deals.length === 0 && !booked;
  const counts = countCalls(sample ? SAMPLE_DEALS.map((d) => d.stage) : calls);
  return (
    <div className={pageFrame}>
      <PageTitle title="Deals" lede="How each call ended, and which playbooks close." aside={<div className="flex flex-wrap gap-2"><Link href="/app/deals/why" className={secondaryAction}>Why People Book</Link><Link href="/app/deals/answers" className={secondaryAction}>Answers That Worked</Link></div>} />
      {sample && <SampleNote>Sample deals show how this screen works. After a call, save how it went on its report and your own deals replace these.</SampleNote>}
      {deals.length === 0 && booked ? <NoDeals /> : (
        <DealsBoard deals={sample ? SAMPLE_DEALS : deals} linked={!sample} query={query}>
          <CallsPanel title={owner ? "The Team's Calls" : "Your Calls"} counts={counts} period={period.key} query={query} />
        </DealsBoard>
      )}
    </div>
  );
}

function NoDeals() {
  return (
    <Panel>
      <div className="flex flex-col items-start gap-3 p-5">
        <p className="m-0 text-[0.9375rem] font-semibold text-pw-ink">No Deals Yet</p>
        <p className="m-0 max-w-[40rem] text-sm text-pw-ink2">
          After a call, open its report and save how it went: won, lost, a next step, no-show or not a fit. Win rates by playbook start from there.
        </p>
        <Link href="/app/calls" className={secondaryAction}>
          Open Your Calls
        </Link>
      </div>
    </Panel>
  );
}

/** How many booked calls were kept, were a fit and were won, over the days picked. */
function CallsPanel({ title, counts, period, query }: { title: string; counts: CallCounts; period: string; query: Query }) {
  const steps = [
    ["Booked", counts.booked],
    ["Showed", counts.showed],
    ["A Fit", counts.fit],
    ["Won", counts.won],
  ] as const;
  return (
    <Panel aria-labelledby="calls-title" className="flex flex-col gap-3 px-5 py-4">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="calls-title" className="m-0 text-base font-bold text-pw-ink">
          {title}
        </h2>
        {counts.unsaid > 0 && <span className="text-xs text-pw-ink2">{counts.unsaid} with no outcome yet</span>}
      </div>
      <dl className="m-0 grid grid-cols-4 gap-3">
        {steps.map(([name, n]) => (
          <div key={name} className="flex min-w-0 flex-col gap-1">
            <dt className="order-2 text-xs font-bold whitespace-nowrap text-pw-ink3">{name}</dt>
            <dd className="order-1 m-0 font-serif text-2xl leading-none text-pw-ink tabular-nums">{n}</dd>
          </div>
        ))}
      </dl>
      <nav aria-label="Period" className="flex self-start gap-1 rounded-full bg-pw-panel p-1">
        {PERIODS.map((p) => (
          <Link
            key={p.key}
            href={`?${new URLSearchParams({ ...Object.fromEntries(Object.entries(query).filter((e) => typeof e[1] === "string")), since: p.key })}`}
            scroll={false}
            aria-current={p.key === period ? "true" : undefined}
            className={cn("rounded-full px-3 py-1 text-sm font-semibold whitespace-nowrap text-pw-ink2 no-underline", p.key === period && "bg-pw-hl text-pw-ink")}
          >
            {p.name}
          </Link>
        ))}
      </nav>
    </Panel>
  );
}

function DealsBoard({ deals, linked, query, children }: { deals: Deal[]; linked: boolean; query: Query; children: React.ReactNode }) {
  const tally = tallyDeals(deals);
  const { rows: shown, ...dealsPage } = pageOf(deals, query.deals);
  const { rows: playbooks, ...playbooksPage } = pageOf(winRatesByPlaybook(deals), query.playbooks, PLAYBOOKS_A_PAGE);
  return (
    <>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Win Rate" value={percent(tally.rate)} note={`${tally.won + tally.lost} decided`} />
        <Stat label="Won" value={String(tally.won)} note={amountsText({ price: tally.wonValue || null, monthly: tally.wonMonthly || null }, "") || undefined} />
        <Stat label="Lost" value={String(tally.lost)} />
        <Stat label="Next Step" value={String(tally.open)} note="Still open" />
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <Panel aria-labelledby="deals-title" className="flex min-w-0 flex-col">
          <PanelHead id="deals-title" title="Every Deal" aside={`${deals.length}`} />
          <ul className="m-0 grow list-none px-5 pb-2">
            {shown.map((d) => (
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
          <Pager of={dealsPage} param="deals" query={query} label="Every Deal" />
        </Panel>

        <div className="flex min-w-0 flex-col gap-4">
          {children}
          <Panel aria-labelledby="playbooks-title" className="flex min-w-0 grow flex-col">
            <PanelHead id="playbooks-title" title="Win Rate By Playbook" />
            <ul className="m-0 grow list-none px-5 pb-2">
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
            <Pager of={playbooksPage} param="playbooks" query={query} label="Win Rate By Playbook" />
          </Panel>
        </div>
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
          <Chip tone={STAGE_TONES[d.stage]}>{STAGE_NAMES[d.stage]}</Chip>
          {(d.value !== null || d.monthly !== null) && <span className="text-xs text-pw-ink2 tabular-nums">{amountsText({ price: d.value, monthly: d.monthly }, "")}</span>}
        </span>
      </span>
      {(d.reason || d.nextStep) && (
        <span className="truncate text-sm text-pw-ink2">
          {d.reason ?? `Next: ${d.nextStep}`}
          {d.reason && d.nextStep && <> · Next: {d.nextStep}</>}
        </span>
      )}
    </>
  );
}
