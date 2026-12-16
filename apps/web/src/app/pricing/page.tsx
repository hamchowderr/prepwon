import type { Metadata } from "next";
import Link from "next/link";
import { Check } from "@/components/site/check";
import { Faq, type Question } from "@/components/site/faq";
import { Placeholder } from "@/components/site/placeholder";
import { SiteShell } from "@/components/site/shell";
import { CONTACT_HREF, START_HREF } from "@/lib/site";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Pricing",
  description: "Pay for the calls you prepare. Every plan includes the research, the AI and the notetaker.",
};

type Plan = {
  name: string;
  who: string;
  price: React.ReactNode;
  per?: string;
  badge?: string;
  cta: { label: string; href: string; primary: boolean };
  includes: React.ReactNode[];
};

const PLANS: Plan[] = [
  {
    name: "Solo",
    who: "One person running their own calls.",
    price: <Placeholder label="PRICE" />,
    per: "per month",
    cta: { label: "Start free", href: START_HREF, primary: true },
    includes: [
      <>
        <Placeholder label="N" /> briefs a month
      </>,
      <>
        <Placeholder label="N" /> hours of notetaker
      </>,
      "Live co-pilot and their screen",
      "One calendar, one CRM",
      "Slack, Teams or Telegram messages",
    ],
  },
  {
    name: "Team",
    who: "A sales team sharing one playbook.",
    price: <Placeholder label="PRICE" />,
    per: "per rep, per month",
    badge: "Most teams pick this",
    cta: { label: "Start free", href: START_HREF, primary: true },
    includes: [
      <>
        <Placeholder label="N" /> briefs per rep a month
      </>,
      <>
        <Placeholder label="N" /> notetaker hours per rep
      </>,
      "Everything in Solo",
      "Owner, Manager and Rep roles",
      "Each rep's own calendar",
    ],
  },
  {
    name: "Organization",
    who: "Agencies, advisors and chambers with many users.",
    price: "Let's talk",
    cta: { label: "Talk to us", href: CONTACT_HREF, primary: false },
    includes: [
      "Usage set for your volume",
      "Everything in Team",
      "Several playbooks",
      "Help moving your service menu in",
      "Invoice billing",
    ],
  },
];

/** true = included, false = not included, string = the amount. */
const COMPARE: { feature: string; plans: [boolean | string, boolean | string, boolean | string] }[] = [
  { feature: "Pre-call briefs and website audits", plans: [true, true, true] },
  { feature: "Research on the person and company", plans: [true, true, true] },
  { feature: "Notetaker on Zoom, Meet, Teams, Webex", plans: [true, true, true] },
  { feature: "Live co-pilot", plans: [true, true, true] },
  { feature: "Show their numbers on the bot's camera", plans: [true, true, true] },
  { feature: "CRM notes and fields", plans: ["1 CRM", "1 CRM", "Several"] },
  { feature: "Playbooks", plans: ["1", "1", "Several"] },
  { feature: "Roles and team view", plans: [false, true, true] },
];

const QUESTIONS: Question[] = [
  {
    q: "What is a brief?",
    a: "One booked call, researched: the company and person, their website read and audited against your playbook, with questions to ask. Briefs you run by typing a website count the same.",
  },
  {
    q: "What if I use more than my plan?",
    a: "Your usage shows on the dashboard, and you get a warning before you reach the limit. Nothing extra is charged without your OK.",
  },
  {
    q: "Is there a free start?",
    a: (
      <>
        Yes. New accounts get <Placeholder label="N" /> briefs and <Placeholder label="N" /> notetaker hours,
        with no card. Upgrade when you want to keep going.
      </>
    ),
  },
  {
    q: "Do I pay for AI or meeting bot accounts?",
    a: "No. Research, AI and the notetaker run on Prepwon's accounts and are part of the plan.",
  },
];

function Cell({ value }: { value: boolean | string }) {
  const base = "p-[14px_16px] text-center [border-bottom:1px_solid_#e6e1ee]";
  if (value === true) {
    return (
      <td className={cn(base, "font-extrabold text-[#2f6b45]")}>
        <span aria-hidden="true">✓</span>
        <span className="sr-only">Included</span>
      </td>
    );
  }
  if (value === false) {
    return (
      <td className={base}>
        <span aria-hidden="true">—</span>
        <span className="sr-only">Not included</span>
      </td>
    );
  }
  return <td className={base}>{value}</td>;
}

export default function PricingPage() {
  return (
    <SiteShell tone="day" current="/pricing">
      <section className="p-[72px_0_40px]">
        <div className="wrap flex flex-col items-center gap-[18px] text-center">
          <p className="m-0 text-[15px] font-extrabold text-[#6b2f22]">Pricing</p>
          <h1 className="m-0 font-serif text-[56px] leading-[1.05] font-semibold tracking-[-0.015em] max-[760px]:text-[42px]">
            Pay for the calls you prepare.
          </h1>
          <p className="m-0 max-w-[660px] text-[19px] text-[#5e5c6e]">
            Every plan includes the research, the AI and the notetaker. Start free with no card.
          </p>
        </div>
      </section>
      <section className="p-[16px_0_72px]">
        <div className="wrap grid grid-cols-[repeat(auto-fit,minmax(min(290px,100%),1fr))] items-stretch gap-[20px]">
          {PLANS.map((plan) => (
            <div
              key={plan.name}
              className={cn(
                "flex flex-col gap-[16px] rounded-[16px] bg-[#fffefa] p-[28px]",
                plan.badge ? "[border:2px_solid_#3b426d]" : "[border:1px_solid_#d9d4e6]",
              )}
            >
              {plan.badge ? (
                <span className="chip self-start bg-[#3b426d] text-[#fff]">{plan.badge}</span>
              ) : (
                <span className="h-[24px]" />
              )}
              <h2 className="m-0 font-serif text-[30px] font-semibold">{plan.name}</h2>
              <p className="m-0 min-h-[46px] text-[15px] text-[#5e5c6e]">{plan.who}</p>
              <p className="m-0 flex flex-wrap items-baseline gap-[8px]">
                <span className="font-serif text-[40px] font-semibold">{plan.price}</span>
                {plan.per && <span className="text-[14px] text-[#5e5c6e]">{plan.per}</span>}
              </p>
              {plan.cta.primary ? (
                <Link className="btn pri w-full" href={plan.cta.href}>
                  {plan.cta.label}
                </Link>
              ) : (
                <a className="btn sec w-full" href={plan.cta.href}>
                  {plan.cta.label}
                </a>
              )}
              <ul className="m-0 flex list-none flex-col gap-[10px] [border-top:1px_solid_#e6e1ee] p-[16px_0_0] text-[15px]">
                {plan.includes.map((item, i) => (
                  <li key={i} className="flex items-start gap-[10px]">
                    <Check />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <p className="wrap m-[16px_auto_0] text-[13px] text-[#5e5c6e]">
          Prices and limits are placeholders until set.
        </p>
      </section>
      <section className="[border-top:1px_solid_#d9d4e6] bg-[#fffefa] p-[72px_0]">
        <div className="wrap flex flex-col gap-[28px]">
          <h2 className="m-0 font-serif text-[38px] font-semibold">Compare plans</h2>
          <div className="overflow-x-auto rounded-[14px] [border:1px_solid_#d9d4e6]">
            <table className="w-full min-w-[620px] [border-collapse:collapse] text-[15px]">
              <thead>
                <tr className="bg-[#f6f0e4]">
                  <th scope="col" className="p-[14px_16px] text-left text-[13px] text-[#5e5c6e]">
                    Feature
                  </th>
                  {PLANS.map((plan) => (
                    <th key={plan.name} scope="col" className="p-[14px_16px] text-[13px] text-[#5e5c6e]">
                      {plan.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {COMPARE.map((row) => (
                  <tr key={row.feature}>
                    <th
                      scope="row"
                      className="p-[14px_16px] text-left font-bold [border-bottom:1px_solid_#e6e1ee]"
                    >
                      {row.feature}
                    </th>
                    {row.plans.map((value, i) => (
                      <Cell key={i} value={value} />
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>
      <section className="[border-top:1px_solid_#d9d4e6] p-[72px_0_88px]">
        <div className="wrap grid grid-cols-[repeat(auto-fit,minmax(min(320px,100%),1fr))] gap-[48px]">
          <div className="flex max-w-[760px] flex-col gap-[12px] text-left">
            <p className="m-0 text-[15px] font-extrabold text-[#6b2f22]">FAQ</p>
            <h2 className="m-0 font-serif text-[42px] leading-[1.08] font-semibold tracking-[-0.01em] text-[#1e2033]">
              Pricing questions
            </h2>
          </div>
          <Faq tone="day" questions={QUESTIONS} defaultOpen="What is a brief?" />
        </div>
      </section>
    </SiteShell>
  );
}
