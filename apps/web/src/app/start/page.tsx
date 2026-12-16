import type { Metadata } from "next";
import { SiteShell } from "@/components/site/shell";
import { StartForm } from "@/components/site/start-form";
import { TOOLS } from "@/lib/integrations";

export const metadata: Metadata = {
  title: "Start free",
  description: "Start free with your company website and work email. No card.",
};

const NEXT_STEPS = [
  {
    title: "Connect your calendar",
    body: "Google or Outlook. Prepwon watches for booked calls with a meeting link.",
  },
  {
    title: "Add your services",
    body: "Start from an industry playbook or type your own services and prices.",
  },
  { title: "Connect your CRM", body: "Optional. GoHighLevel, HubSpot, Salesforce or FluentCRM." },
  { title: "Your next booked call gets a brief", body: "You get a message when it is ready." },
];

const CONNECT_LOGOS = [
  TOOLS.googleCalendar,
  TOOLS.outlookCalendar,
  TOOLS.gohighlevel,
  TOOLS.hubspot,
  TOOLS.salesforce,
  TOOLS.fluentcrm,
];

export default function StartPage() {
  return (
    <SiteShell tone="day" current="/start" className="[&_main]:p-[64px_0_96px]">
      <div className="wrap grid grid-cols-[repeat(auto-fit,minmax(min(360px,100%),1fr))] items-start gap-[56px]">
        <div className="card flex max-w-[480px] flex-col gap-[18px] p-[36px] max-[760px]:p-[24px]">
          <h1 className="m-0 font-serif text-[40px] leading-[1.1] font-semibold">Start free</h1>
          <p className="m-0 text-[16px] text-[#5e5c6e]">
            No card. Your first{" "}
            <span
              className="rounded-[6px] [border:1.5px_dashed_#858396] p-[0_6px] font-mono text-[14px]"
              title="Number to be announced"
            >
              N
            </span>{" "}
            briefs are on us.
          </p>
          <StartForm tone="day" />
          <p className="m-0 text-[13px] text-[#5e5c6e]">
            Already have an account? The same form signs you in. By continuing you agree to the{" "}
            <a href="#terms">Terms</a> and <a href="#privacy">Privacy policy</a>.
          </p>
        </div>
        <div className="flex flex-col gap-[24px] pt-[12px]">
          <h2 className="m-0 font-serif text-[32px] font-semibold">What happens next</h2>
          <ol className="m-0 flex list-none flex-col p-0">
            {NEXT_STEPS.map((step, i) => {
              const last = i === NEXT_STEPS.length - 1;
              return (
                <li
                  key={step.title}
                  className="grid grid-cols-[40px_1fr] gap-[14px] [border-top:1px_solid_#d9d4e6] p-[18px_0]"
                >
                  <span
                    className={
                      last
                        ? "inline-flex h-[32px] w-[32px] items-center justify-center rounded-full bg-[#f2b89a] text-[14px] font-extrabold text-[#1e2033]"
                        : "inline-flex h-[32px] w-[32px] items-center justify-center rounded-full bg-[#3b426d] text-[14px] font-extrabold text-[#fff]"
                    }
                  >
                    {i + 1}
                  </span>
                  <div>
                    <p className="m-0 text-[17px] font-extrabold">{step.title}</p>
                    <p className="m-[4px_0_0] text-[15px] text-[#5e5c6e]">{step.body}</p>
                  </div>
                </li>
              );
            })}
          </ol>
          <div className="flex flex-wrap items-center gap-[14px] text-[14px] text-[#5e5c6e]">
            {CONNECT_LOGOS.map((t) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                key={t.name}
                src={t.logo}
                alt={t.name}
                width={22}
                height={22}
                className="h-[22px] w-[22px] flex-none object-contain"
              />
            ))}
            <span>Each connects with its own sign-in.</span>
          </div>
        </div>
      </div>
    </SiteShell>
  );
}
