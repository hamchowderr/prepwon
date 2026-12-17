import type { Metadata } from "next";
import Link from "next/link";
import { Chip, Panel, PanelHead, primaryAction, SampleNote, secondaryAction } from "@/components/app/parts";
import { BUSINESS_FACTS, CALL_STEPS, LEVERS, NEXT_CALL, SERVICES, WEBSITE_RUNS } from "@/lib/sample";

export const metadata: Metadata = { title: "Brief" };

/** A lead's full brief (Brief.html): what to lead with, the numbers to walk, the five steps. */
export default function BriefPage() {
  const call = NEXT_CALL;
  return (
    <div className="flex flex-col gap-5 px-5 py-6 sm:px-8">
      <SampleNote>Sample brief. Each booked call gets one like it, written from the prospect&apos;s website and your playbooks.</SampleNote>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-4">
          <span className="flex size-14 flex-none items-center justify-center rounded-[12px] border border-pw-line bg-pw-panel font-serif text-2xl text-pw-ink2">
            R
          </span>
          <div>
            <h1 className="m-0 font-serif text-[2.25rem] leading-tight font-medium text-pw-ink sm:text-[2.5rem]">{call.business}</h1>
            <p className="m-0 text-sm text-pw-ink2">
              {call.contact}, {call.role} · {call.email} · {call.website} · Booked through {call.bookedVia}
            </p>
          </div>
        </div>
        <div className="flex flex-col items-end gap-2">
          <div className="flex gap-2">
            <Chip tone="accent">Today 10:30 AM · {call.platform}</Chip>
            <Chip tone="live">Bot joins 10:29</Chip>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled className={secondaryAction}>
              Read the website again
            </button>
            <Link href="/app/live" className={primaryAction}>
              Open live co-pilot →
            </Link>
          </div>
        </div>
      </div>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="flex min-w-0 flex-col gap-5">
          <section className="rounded-[14px] bg-[#3b426d] p-6 text-[#fbf6ee]">
            <p className="m-0 text-xs font-bold tracking-[0.08em] text-[#f2b89a] uppercase">Lead with · scores 9 of 10</p>
            <p className="m-0 mt-2 text-sm text-[#e9e2f2]">Worth about +$41,600 a year · $1,500 setup + $297 a month · from your playbook</p>
            <h2 className="m-0 mt-2 font-serif text-[2rem] font-medium">Missed-call text-back</h2>
            <p className="m-0 mt-2 font-serif text-xl leading-snug italic">
              “When you&apos;re on a job and the phone rings, what happens to that call?”
            </p>
            <p className="m-0 mt-3 text-sm text-[#e9e2f2]">
              Their contact page says “Leave a message and we&apos;ll call you back within 24 hours.” Their ads send people to a
              phone number only.
            </p>
          </section>

          <Panel>
            <PanelHead title="Walk the numbers with them" aside="2 of 5 said on the booking form · type the rest as they answer" />
            <div className="overflow-x-auto">
              <table className="w-full min-w-[40rem] border-collapse text-sm">
                <thead>
                  <tr className="bg-pw-panel text-left text-xs font-bold text-pw-ink3">
                    <th className="px-5 py-2.5">Lever</th>
                    <th className="px-3 py-2.5">Usual</th>
                    <th className="px-3 py-2.5">Theirs</th>
                    <th className="px-3 py-2.5">Source</th>
                    <th className="px-3 py-2.5">Question</th>
                  </tr>
                </thead>
                <tbody>
                  {LEVERS.map((l) => (
                    <tr key={l.name} className="border-t border-pw-line">
                      <th scope="row" className="px-5 py-3 text-left font-bold text-pw-ink">
                        {l.name}
                      </th>
                      <td className="px-3 py-3 text-pw-ink3">{l.usual}</td>
                      <td className="px-3 py-3">
                        <input
                          aria-label={`${l.name}: theirs`}
                          defaultValue={l.source === "Said" ? l.value : ""}
                          placeholder="Type theirs"
                          className={
                            l.source === "Said"
                              ? "min-h-10 w-28 rounded-[8px] border border-pw-ink3 bg-pw-surface px-2 text-pw-ink"
                              : "min-h-10 w-28 rounded-[8px] border border-dashed border-pw-ink3 bg-transparent px-2 text-pw-ink placeholder:text-pw-ink3"
                          }
                        />
                      </td>
                      <td className="px-3 py-3">
                        <Chip tone={l.source === "Said" ? "accent" : "plain"}>{l.source}</Chip>
                      </td>
                      <td className="px-3 py-3 text-pw-ink2">Ask: {l.question}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>

          <Panel>
            <PanelHead title="The call in five steps" aside="The co-pilot follows the same steps live" />
            <ol className="m-0 list-none px-5 pb-3">
              {CALL_STEPS.map((s, i) => (
                <li key={s.step} className="grid grid-cols-[2rem_1fr] gap-3 border-t border-pw-line py-3 first:border-t-0">
                  <span className="flex size-7 items-center justify-center rounded-full bg-pw-panel text-xs font-bold text-pw-ink">
                    {i + 1}
                  </span>
                  <div>
                    <p className="m-0 text-xs font-bold tracking-[0.08em] text-pw-warn uppercase">{s.step}</p>
                    <p className="m-0 text-[0.9375rem] text-pw-ink">{s.ask}</p>
                  </div>
                </li>
              ))}
            </ol>
          </Panel>
        </div>

        <div className="flex flex-col gap-4">
          <Panel>
            <PanelHead title="The business" />
            <dl className="m-0 grid grid-cols-[6rem_1fr] gap-x-3 gap-y-2 px-5 pb-4 text-sm">
              {BUSINESS_FACTS.map((f, i) => (
                <div key={f.label} className="contents">
                  <dt className="text-pw-ink3">{f.label}</dt>
                  <dd className="m-0 text-pw-ink">
                    {f.value} <span className="rounded bg-pw-hl px-1 text-xs text-pw-ink2">{i + 1}</span>
                  </dd>
                </div>
              ))}
            </dl>
          </Panel>
          <Panel>
            <PanelHead title="What their website runs" aside="From their website" />
            <ul className="m-0 list-none px-5 pb-2">
              {WEBSITE_RUNS.map((w) => (
                <li key={w.name} className="flex items-center justify-between border-t border-pw-line py-2.5 first:border-t-0">
                  <span className="leading-tight">
                    <span className="block text-sm font-semibold text-pw-ink">{w.name}</span>
                    <span className="text-xs text-pw-ink3">{w.kind}</span>
                  </span>
                  <Chip tone={w.found ? "accent" : "warn"}>{w.found ? "Found" : "Missing"}</Chip>
                </li>
              ))}
            </ul>
          </Panel>
          <Panel className="p-5">
            <h2 className="m-0 text-base font-extrabold text-pw-ink">In their words</h2>
            <p className="m-0 mt-2 font-serif text-lg leading-snug text-pw-ink italic">
              “We lose jobs when nobody picks up. I want more booked estimates without hiring another person.”
            </p>
            <p className="m-0 mt-2 text-xs text-pw-ink3">Booking form · Biggest problem</p>
          </Panel>
          <Panel>
            <PanelHead title="Next best services" aside={<Link href="/app/playbooks" className="font-bold underline">All services →</Link>} />
            <ul className="m-0 list-none px-5 pb-2">
              {SERVICES.map((s) => (
                <li key={s.name} className="flex items-center justify-between border-t border-pw-line py-2.5 first:border-t-0">
                  <span className="leading-tight">
                    <span className="block text-sm font-semibold text-pw-ink">{s.name}</span>
                    <span className="text-xs text-pw-ink3">{s.why}</span>
                  </span>
                  <span className="font-serif text-2xl text-pw-ink">
                    {s.score}
                    <span className="text-xs text-pw-ink3">/10</span>
                  </span>
                </li>
              ))}
            </ul>
          </Panel>
        </div>
      </div>
    </div>
  );
}
