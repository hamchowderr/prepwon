import type { Metadata } from "next";
import Link from "next/link";
import { Check } from "@/components/site/check";
import { SiteShell } from "@/components/site/shell";
import { START_HREF } from "@/lib/site";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Who It's for",
  description:
    "For anyone whose next sale starts on a call: agencies and consultants, founder-led businesses, small sales teams, advisors and chambers.",
};

type Audience = {
  id: string;
  name: string;
  /** Shorter label for the jump links under the heading. */
  short?: string;
  title: string;
  body: string;
  points: string[];
  /** Sample pn beside the text. */
  sample: { title: string; meta: string; rows: [string, string][] };
};

const AUDIENCES: Audience[] = [
  {
    id: "agencies",
    name: "Agencies and Consultants",
    title: "Prepare Every Discovery Call Against Your Own Service Menu",
    body: "Your calls cover a different industry every day, and each rep prepares in their own way. Prepwon reads each prospect's business against your services and prices, so every rep walks in with the same research and the right offer.",
    points: [
      "Your services and prices in one playbook every rep uses",
      "The notetaker joins under your agency's name",
      "Notes land on the contact in GoHighLevel or HubSpot",
    ],
    sample: {
      title: "Northwind Automation",
      meta: "Agency · 3 reps",
      rows: [
        ["Calls this week", "14"],
        ["Reports ready", "14"],
        ["Top offer", "Lead follow-up"],
      ],
    },
  },
  {
    id: "founders",
    name: "Founder-Led Businesses",
    title: "Sell Like You Had a Day to Prepare",
    body: "You run the business and the sales calls. Prepwon does the homework from the booking alone and keeps you on their numbers during the call, so you stop winging discovery and stop writing notes at night.",
    points: [
      "A pre-call report in your inbox before every booked call",
      "The next question on screen while you talk",
      "Follow-up notes written for you",
    ],
    sample: {
      title: "Your Next Call",
      meta: "Thu 10:30 · Zoom",
      rows: [
        ["Likely problem", "Slow call back"],
        ["Ask first", "Calls to voicemail?"],
        ["Best fit", "Text back"],
      ],
    },
  },
  {
    id: "teams",
    name: "Small Sales Teams",
    title: "The Same Good Call, From Every Rep",
    body: "New reps ask different questions and log different notes. Prepwon gives every rep the same pre-call report and the same co-pilot, and puts each call's numbers and next step in the CRM where the manager can see them.",
    points: [
      "Owner, Manager and Rep roles",
      "Each rep sees their own calls; managers see all",
      "Every call's five numbers saved in the CRM",
    ],
    sample: {
      title: "Team Calls",
      meta: "This week",
      rows: [
        ["Calls with all five numbers", "11 of 16"],
        ["Next step agreed", "13 of 16"],
        ["Notes filed", "16 of 16"],
      ],
    },
  },
  {
    id: "advisors",
    name: "Advisors and Chambers of Commerce",
    short: "Advisors and Chambers",
    title: "Meet a Member Business Already Knowing Its Numbers",
    body: "You meet many small businesses, each with its own trade. Prepwon reads a member's website before the meeting and pulls together a pre-call report on the business and the problems its industry usually has, so the conversation starts with their numbers, not small talk.",
    points: [
      "A quick read of any business from its website",
      "The five profit numbers as a shared language",
      "Their screen shows the owner their own figures",
    ],
    sample: {
      title: "Member Meeting",
      meta: "Tue 2:00 · Google Meet",
      rows: [
        ["Business type", "Landscaping"],
        ["Pages read", "17"],
        ["Likely problem", "No online quotes"],
      ],
    },
  },
];

export default function WhoItsForPage() {
  return (
    <SiteShell tone="night" current="/who-its-for">
      <section className="p-[72px_0_48px]">
        <div className="w flex flex-col items-center gap-[20px] text-center">
          <h1 className="m-0 max-w-[860px] font-serif text-[56px] leading-[1.05] font-normal tracking-[-0.04em] max-[760px]:text-[42px]">
            For Anyone Whose Next Sale Starts on a Call.
          </h1>
          <p className="m-0 max-w-[680px] text-[19px] text-[#9a96aa]">
            The same research, co-pilot and follow-up, set up for how you sell.
          </p>
          <nav aria-label="Audiences" className="mt-[8px] grid w-full max-w-[900px] grid-cols-2 gap-[10px] lg:grid-cols-4 [&>a]:justify-center [&>a]:text-center">
            {AUDIENCES.map((a) => (
              <a key={a.id} className="b bg px-[10px] text-[13px] sm:text-[14px]" href={`#${a.id}`}>
                {a.short ?? a.name}
              </a>
            ))}
          </nav>
        </div>
      </section>
      {AUDIENCES.map((a, i) => (
        <section
          key={a.id}
          id={a.id}
          className={cn(
            "[border-top:1px_solid_rgba(241,236,246,.10)] p-[72px_0]",
            i % 2 === 0 ? "bg-transparent" : "bg-[#16172a]",
          )}
        >
          <div className="w grid grid-cols-[repeat(auto-fit,minmax(min(380px,100%),1fr))] items-center gap-[56px]">
            <div className="flex max-w-[520px] flex-col gap-[14px]">
              <h2 className="m-0 font-serif text-[40px] leading-[1.08] font-normal tracking-[-0.03em]">{a.title}</h2>
              <p className="m-0 text-[17px] text-[#9a96aa]">{a.body}</p>
              <ul className="m-[4px_0_0] flex list-none flex-col gap-[10px] p-0 text-[16px]">
                {a.points.map((point) => (
                  <li key={point} className="flex items-start gap-[10px]">
                    <Check />
                    <span>{point}</span>
                  </li>
                ))}
              </ul>
              <Link className="b bp text-[#1e2033] mt-[8px] self-start" href={START_HREF}>
                Start Free
              </Link>
            </div>
            <div className="pn flex flex-col gap-[4px] p-[24px]">
              <p className="m-0 font-serif text-[26px] font-normal">{a.sample.title}</p>
              <p className="m-[0_0_10px] text-[14px] text-[#9a96aa]">{a.sample.meta}</p>
              {a.sample.rows.map(([label, value]) => (
                <div
                  key={label}
                  className="flex flex-wrap justify-between gap-[12px] [border-top:1px_solid_rgba(241,236,246,.10)] p-[12px_0]"
                >
                  <span className="text-[15px] text-[#9a96aa]">{label}</span>
                  <span className="text-[15px] font-semibold">{value}</span>
                </div>
              ))}
            </div>
          </div>
        </section>
      ))}
      <section className="bg-[#3b426d] p-[64px_0] text-[#fff]">
        <div className="w flex flex-wrap items-center justify-between gap-[32px]">
          <div className="flex max-w-[700px] flex-col gap-[10px]">
            <h2 className="m-0 font-serif text-[36px] leading-[1.1] font-normal tracking-[-0.03em]">
              Built for Our Own Sales Calls First.
            </h2>
            <p className="m-0 text-[17px] text-[rgba(243,239,231,.82)]">
              Otaku Solutions, an automation and AI agency, built Prepwon to prepare its own discovery calls
              and uses it on its own calls.
            </p>
          </div>
          <a
            className="btn [border:1.5px_solid_rgba(241,236,246,.14)] text-[#fff] hover:text-[#fff]"
            href="https://otakusolutions.io"
          >
            About Otaku Solutions
          </a>
        </div>
      </section>
    </SiteShell>
  );
}
