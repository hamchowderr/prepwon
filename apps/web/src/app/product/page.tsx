import type { Metadata } from "next";
import Link from "next/link";
import { Check } from "@/components/site/check";
import { SiteShell } from "@/components/site/shell";

export const metadata: Metadata = {
  title: "Product",
  description:
    "One tool from booking to follow-up: pre-call brief, notetaker, live co-pilot, their screen, notes after the call and playbooks.",
};

export default function Page() {
  return (
    <SiteShell tone="night" current="/product">
      <section className="p-[72px_0_56px]">
        <div className="w flex flex-col gap-[20px] max-w-[900px] text-center items-center">
          <h1 className="m-0 font-serif text-[56px] leading-[1.05] font-normal tracking-[-0.04em]">
            One tool from booking to follow-up.
          </h1>
          <p className="m-0 text-[19px] text-[#9a96aa] max-w-[680px]">
            Prepwon researches the business, audits its website against your services, helps you on the call
            and files the notes. Each part works on its own, and they share what they learn.
          </p>
          <nav className="mt-[8px] grid w-full max-w-[900px] grid-cols-2 gap-[10px] sm:grid-cols-3 lg:grid-cols-6 [&>a]:justify-center" aria-label="On this page">
            <a className="b bg text-[14px]" href="#brief">
              Pre-call brief
            </a>
            <a className="b bg text-[14px]" href="#bot">
              Notetaker
            </a>
            <a className="b bg text-[14px]" href="#copilot">
              Live co-pilot
            </a>
            <a className="b bg text-[14px]" href="#screen">
              Their screen
            </a>
            <a className="b bg text-[14px]" href="#after">
              After the call
            </a>
            <a className="b bg text-[14px]" href="#playbook">
              Playbooks
            </a>
          </nav>
        </div>
      </section>
      <section className="p-[72px_0] [border-top:1px_solid_rgba(241,236,246,.10)]" id="brief">
        <div className="w grid grid-cols-[repeat(auto-fit,minmax(min(380px,100%),1fr))] gap-[56px] items-center">
          <div className="flex flex-col gap-[14px] max-w-[470px]">
            <h2 className="m-0 font-serif text-[40px] leading-[1.08] font-normal tracking-[-0.03em]">
              Know where they lose money before you say hello
            </h2>
            <p className="m-0 text-[17px] text-[#9a96aa]">
              A booking from your calendar or form starts the research. Prepwon finds the company and the
              person, reads up to 30 pages of their website, and scores every service in your playbook against
              what it found.
            </p>
            <ul className="m-[6px_0_0] p-0 list-none flex flex-col gap-[10px] text-[16px]">
              <li className="flex gap-[10px] items-start">
                <Check />
                <span>Each finding quotes their website or booking form</span>
              </li>
              <li className="flex gap-[10px] items-start">
                <Check />
                <span>Services scored for need, money and quick win</span>
              </li>
              <li className="flex gap-[10px] items-start">
                <Check />
                <span>Questions to ask, and what each answer tells you</span>
              </li>
              <li className="flex gap-[10px] items-start">
                <Check />
                <span>Ready a few minutes after the booking, with a Slack message</span>
              </li>
            </ul>
          </div>
          <div className="pn overflow-hidden">
            <div className="p-[16px_20px] [border-bottom:1px_solid_rgba(241,236,246,.10)] flex gap-[10px] items-center flex-wrap">
              <span className="font-semibold">Your services, scored for Brightside Dental</span>
              <span className="chip ml-auto bg-[rgba(242,184,154,.12)] text-[#f2b89a]">Dental playbook</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full [border-collapse:collapse] min-w-[440px]">
                <thead>
                  <tr className="bg-[rgba(255,255,255,.03)]">
                    <th
                      className="text-left p-[10px_12px] text-[12px] font-semibold text-[#9a96aa]"
                      scope="col"
                    >
                      Service
                    </th>
                    <th
                      className="text-left p-[10px_12px] text-[12px] font-semibold text-[#9a96aa]"
                      scope="col"
                    >
                      Need
                    </th>
                    <th
                      className="text-left p-[10px_12px] text-[12px] font-semibold text-[#9a96aa]"
                      scope="col"
                    >
                      Could bring in
                    </th>
                    <th
                      className="text-left p-[10px_12px] text-[12px] font-semibold text-[#9a96aa]"
                      scope="col"
                    >
                      Your price
                    </th>
                  </tr>
                </thead>
                <tbody>
                  <tr className="bg-[rgba(47,107,69,.18)]">
                    <th
                      className="text-left p-[11px_12px] font-semibold text-[14px] [border-bottom:1px_solid_rgba(241,236,246,.10)]"
                      scope="row"
                    >
                      Missed-call text back
                    </th>
                    <td className="p-[11px_12px] [border-bottom:1px_solid_rgba(241,236,246,.10)] whitespace-nowrap" aria-label="Need 5 of 5">
                      <i className="inline-block w-[8px] h-[8px] rounded-[2px] mr-[3px] sm:w-[10px] sm:h-[10px] bg-[#8fd1a6]" />
                      <i className="inline-block w-[8px] h-[8px] rounded-[2px] mr-[3px] sm:w-[10px] sm:h-[10px] bg-[#8fd1a6]" />
                      <i className="inline-block w-[8px] h-[8px] rounded-[2px] mr-[3px] sm:w-[10px] sm:h-[10px] bg-[#8fd1a6]" />
                      <i className="inline-block w-[8px] h-[8px] rounded-[2px] mr-[3px] sm:w-[10px] sm:h-[10px] bg-[#8fd1a6]" />
                      <i className="inline-block w-[8px] h-[8px] rounded-[2px] mr-[3px] sm:w-[10px] sm:h-[10px] bg-[#8fd1a6]" />
                    </td>
                    <td className="p-[11px_12px] [border-bottom:1px_solid_rgba(241,236,246,.10)] font-mono text-[13px] whitespace-nowrap">
                      $4,200 / mo
                    </td>
                    <td className="p-[11px_12px] [border-bottom:1px_solid_rgba(241,236,246,.10)] font-mono text-[13px] whitespace-nowrap">
                      $1,500 setup
                    </td>
                  </tr>
                  <tr>
                    <th
                      className="text-left p-[11px_12px] font-semibold text-[14px] [border-bottom:1px_solid_rgba(241,236,246,.10)]"
                      scope="row"
                    >
                      Online booking
                    </th>
                    <td className="p-[11px_12px] [border-bottom:1px_solid_rgba(241,236,246,.10)] whitespace-nowrap" aria-label="Need 4 of 5">
                      <i className="inline-block w-[8px] h-[8px] rounded-[2px] mr-[3px] sm:w-[10px] sm:h-[10px] bg-[#8fd1a6]" />
                      <i className="inline-block w-[8px] h-[8px] rounded-[2px] mr-[3px] sm:w-[10px] sm:h-[10px] bg-[#8fd1a6]" />
                      <i className="inline-block w-[8px] h-[8px] rounded-[2px] mr-[3px] sm:w-[10px] sm:h-[10px] bg-[#8fd1a6]" />
                      <i className="inline-block w-[8px] h-[8px] rounded-[2px] mr-[3px] sm:w-[10px] sm:h-[10px] bg-[#8fd1a6]" />
                      <i className="inline-block w-[8px] h-[8px] rounded-[2px] mr-[3px] sm:w-[10px] sm:h-[10px] bg-[rgba(241,236,246,.10)]" />
                    </td>
                    <td className="p-[11px_12px] [border-bottom:1px_solid_rgba(241,236,246,.10)] font-mono text-[13px] whitespace-nowrap">
                      $2,600 / mo
                    </td>
                    <td className="p-[11px_12px] [border-bottom:1px_solid_rgba(241,236,246,.10)] font-mono text-[13px] whitespace-nowrap">
                      $900 setup
                    </td>
                  </tr>
                  <tr>
                    <th
                      className="text-left p-[11px_12px] font-semibold text-[14px] [border-bottom:1px_solid_rgba(241,236,246,.10)]"
                      scope="row"
                    >
                      Review requests
                    </th>
                    <td className="p-[11px_12px] [border-bottom:1px_solid_rgba(241,236,246,.10)] whitespace-nowrap" aria-label="Need 3 of 5">
                      <i className="inline-block w-[8px] h-[8px] rounded-[2px] mr-[3px] sm:w-[10px] sm:h-[10px] bg-[#8fd1a6]" />
                      <i className="inline-block w-[8px] h-[8px] rounded-[2px] mr-[3px] sm:w-[10px] sm:h-[10px] bg-[#8fd1a6]" />
                      <i className="inline-block w-[8px] h-[8px] rounded-[2px] mr-[3px] sm:w-[10px] sm:h-[10px] bg-[#8fd1a6]" />
                      <i className="inline-block w-[8px] h-[8px] rounded-[2px] mr-[3px] sm:w-[10px] sm:h-[10px] bg-[rgba(241,236,246,.10)]" />
                      <i className="inline-block w-[8px] h-[8px] rounded-[2px] mr-[3px] sm:w-[10px] sm:h-[10px] bg-[rgba(241,236,246,.10)]" />
                    </td>
                    <td className="p-[11px_12px] [border-bottom:1px_solid_rgba(241,236,246,.10)] font-mono text-[13px] whitespace-nowrap">
                      $1,100 / mo
                    </td>
                    <td className="p-[11px_12px] [border-bottom:1px_solid_rgba(241,236,246,.10)] font-mono text-[13px] whitespace-nowrap">
                      $300 / mo
                    </td>
                  </tr>
                  <tr>
                    <th
                      className="text-left p-[11px_12px] font-semibold text-[14px] [border-bottom:1px_solid_rgba(241,236,246,.10)]"
                      scope="row"
                    >
                      Reactivation campaign
                    </th>
                    <td className="p-[11px_12px] [border-bottom:1px_solid_rgba(241,236,246,.10)] whitespace-nowrap" aria-label="Need 2 of 5">
                      <i className="inline-block w-[8px] h-[8px] rounded-[2px] mr-[3px] sm:w-[10px] sm:h-[10px] bg-[#8fd1a6]" />
                      <i className="inline-block w-[8px] h-[8px] rounded-[2px] mr-[3px] sm:w-[10px] sm:h-[10px] bg-[#8fd1a6]" />
                      <i className="inline-block w-[8px] h-[8px] rounded-[2px] mr-[3px] sm:w-[10px] sm:h-[10px] bg-[rgba(241,236,246,.10)]" />
                      <i className="inline-block w-[8px] h-[8px] rounded-[2px] mr-[3px] sm:w-[10px] sm:h-[10px] bg-[rgba(241,236,246,.10)]" />
                      <i className="inline-block w-[8px] h-[8px] rounded-[2px] mr-[3px] sm:w-[10px] sm:h-[10px] bg-[rgba(241,236,246,.10)]" />
                    </td>
                    <td className="p-[11px_12px] [border-bottom:1px_solid_rgba(241,236,246,.10)] font-mono text-[13px] whitespace-nowrap">
                      Ask on the call
                    </td>
                    <td className="p-[11px_12px] [border-bottom:1px_solid_rgba(241,236,246,.10)] font-mono text-[13px] whitespace-nowrap">
                      $1,200
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
            <div className="p-[14px_20px] text-[14px] text-[#9a96aa] bg-transparent">
              Need comes from what the research found. A service with no proof becomes a question for the
              call and never scores above half.
            </div>
          </div>
        </div>
      </section>
      <section className="p-[72px_0] [border-top:1px_solid_rgba(241,236,246,.10)]" id="bot">
        <div className="w grid grid-cols-[repeat(auto-fit,minmax(min(380px,100%),1fr))] gap-[56px] items-center">
          <div className="pn p-[22px] flex flex-col gap-[16px]">
            <div className="grid grid-cols-2 gap-[10px]">
              <span className="inline-flex items-center gap-[8px] [border:1px_solid_rgba(241,236,246,.10)] rounded-[10px] p-[8px_12px] text-[14px] font-bold bg-[rgba(255,255,255,.04)]">
                <img
                  className="w-[22px] h-[22px] object-contain flex-none"
                  src="/logos/zoom.svg"
                  alt="Zoom"
                  width="22"
                  height="22"
                />
                Zoom
              </span>
              <span className="inline-flex items-center gap-[8px] [border:1px_solid_rgba(241,236,246,.10)] rounded-[10px] p-[8px_12px] text-[14px] font-bold">
                <img
                  className="w-[22px] h-[22px] object-contain flex-none"
                  src="/logos/google-meet.svg"
                  alt="Google Meet"
                  width="22"
                  height="22"
                />
                Google Meet
              </span>
              <span className="inline-flex items-center gap-[8px] [border:1px_solid_rgba(241,236,246,.10)] rounded-[10px] p-[8px_12px] text-[14px] font-bold">
                <img
                  className="w-[22px] h-[22px] object-contain flex-none"
                  src="/logos/microsoft-teams.svg"
                  alt="Microsoft Teams"
                  width="22"
                  height="22"
                />
                Microsoft Teams
              </span>
              <span className="inline-flex items-center gap-[8px] [border:1px_solid_rgba(241,236,246,.10)] rounded-[10px] p-[8px_12px] text-[14px] font-bold">
                <img
                  className="w-[22px] h-[22px] object-contain flex-none"
                  src="/logos/webex.svg"
                  alt="Webex"
                  width="22"
                  height="22"
                />
                Webex
              </span>
            </div>
            <span className="text-[13px] font-semibold text-[#9a96aa]">Meeting link</span>
            <div className="flex gap-[10px] flex-wrap">
              <span className="[flex:1_1_240px] flex min-h-[44px] items-center overflow-hidden rounded-[8px] [border:1px_solid_#9a96aa] bg-[#16172a] p-[0_12px] text-[16px] whitespace-nowrap text-[#f3efe7]">
                https://us02web.zoom.us/j/8412…
              </span>
              <span className="b bp text-[#1e2033]">Send the notetaker</span>
            </div>
            <div className="flex gap-[12px] items-center [border-top:1px_solid_rgba(241,236,246,.10)] pt-[14px] flex-wrap">
              <img
                className="w-[22px] h-[22px] object-contain flex-none"
                src="/logos/google-calendar.svg"
                alt="Google Calendar"
                width="22"
                height="22"
              />
              <img
                className="w-[22px] h-[22px] object-contain flex-none"
                src="/logos/outlook-calendar.svg"
                alt="Outlook Calendar"
                width="22"
                height="22"
              />
              <span className="text-[15px]">
                Or join every call on your calendar that has a meeting link.
              </span>
            </div>
          </div>
          <div className="flex flex-col gap-[14px] max-w-[470px]">
            <h2 className="m-0 font-serif text-[40px] leading-[1.08] font-normal tracking-[-0.03em]">
              Send it to any call, or to all of them
            </h2>
            <p className="m-0 text-[17px] text-[#9a96aa]">
              Pick the meeting app and paste the link, or let Prepwon join every call on your calendar. The
              notetaker joins under the name you choose and transcribes as people talk.
            </p>
            <ul className="m-[6px_0_0] p-0 list-none flex flex-col gap-[10px] text-[16px]">
              <li className="flex gap-[10px] items-start">
                <Check />
                <span>Zoom, Google Meet, Microsoft Teams and Webex</span>
              </li>
              <li className="flex gap-[10px] items-start">
                <Check />
                <span>Your own bot name, like Dana's notetaker</span>
              </li>
              <li className="flex gap-[10px] items-start">
                <Check />
                <span>Transcript lines arrive within seconds</span>
              </li>
            </ul>
          </div>
        </div>
      </section>
      <section className="p-[72px_0] [border-top:1px_solid_rgba(241,236,246,.10)]" id="copilot">
        <div className="w grid grid-cols-[repeat(auto-fit,minmax(min(380px,100%),1fr))] gap-[56px] items-center">
          <div className="flex flex-col gap-[14px] max-w-[470px]">
            <h2 className="m-0 font-serif text-[40px] leading-[1.08] font-normal tracking-[-0.03em]">
              Your next question, while they are still talking
            </h2>
            <p className="m-0 text-[17px] text-[#9a96aa]">
              The co-pilot listens for the five numbers behind profit: leads, conversion, sales per customer,
              average sale and margin. When it hears one it updates the picture and tells you which number is
              weakest and what to ask next.
            </p>
            <ul className="m-[6px_0_0] p-0 list-none flex flex-col gap-[10px] text-[16px]">
              <li className="flex gap-[10px] items-start">
                <Check />
                <span>Tracks where you are: goal, leak, numbers, offer</span>
              </li>
              <li className="flex gap-[10px] items-start">
                <Check />
                <span>Ranks your offers by fit and value as numbers come in</span>
              </li>
              <li className="flex gap-[10px] items-start">
                <Check />
                <span>Estimates use the profit formula on the numbers they said</span>
              </li>
            </ul>
          </div>
          <div className="bg-[#16172a] rounded-[16px] overflow-hidden text-[#f3efe7] [border:1px_solid_rgba(241,236,246,.10)]">
            <div className="flex items-center gap-[14px] p-[14px_18px] [border-bottom:1px_solid_#3b426d] flex-wrap text-[14px]">
              <span className="flex items-center gap-[8px] font-mono font-bold">
                <i className="w-[9px] h-[9px] rounded-full bg-[#e5484d]" aria-hidden="true" />
                LIVE 14:32
              </span>
              <span className="font-semibold">
                Dana Reyes <span className="font-medium opacity-[.75]">· Brightside Dental</span>
              </span>
              <span className="ml-auto flex gap-[6px] flex-wrap">
                <span className="text-[12px] font-semibold p-[5px_10px] rounded-full bg-[rgba(255,255,255,.08)]">
                  Goal ✓
                </span>
                <span className="text-[12px] font-semibold p-[5px_10px] rounded-full bg-[#fdcc5c] text-[#1e2033]">
                  Leak
                </span>
                <span className="text-[12px] font-semibold p-[5px_10px] rounded-full bg-[rgba(255,255,255,.08)] text-[rgba(241,236,246,.75)]">
                  Numbers
                </span>
                <span className="text-[12px] font-semibold p-[5px_10px] rounded-full bg-[rgba(255,255,255,.08)] text-[rgba(241,236,246,.75)]">
                  Offer
                </span>
              </span>
            </div>
            <div className="p-[18px] flex flex-col gap-[14px]">
              <div className="bg-[#3b426d] rounded-[14px] p-[18px_20px] flex flex-col gap-[8px]">
                <p className="m-0 text-[12px] font-semibold text-[#fdcc5c]">Ask next</p>
                <p className="m-0 font-serif text-[25px] leading-[1.18] font-normal">
                  "Of the calls you miss, how many become booked visits?"
                </p>
                <p className="m-0 text-[14px] opacity-[.85]">
                  She said 40% of calls go to voicemail. Conversion is her weakest number.
                </p>
              </div>
              <div className="[border:2px_solid_#8fd1a6] bg-[rgba(47,107,69,.25)] rounded-[12px] p-[12px_14px] flex justify-between gap-[10px] items-center flex-wrap">
                <span className="text-[14px]">
                  <b>Best offer now:</b> Missed-call text back
                </span>
                <span className="font-serif text-[24px] font-normal text-[#b9e6c8]">+$4,200 / mo</span>
              </div>
              <div className="bg-[rgba(255,255,255,.04)] text-[#f3efe7] rounded-[12px] p-[12px_14px] text-[14px] leading-[1.5] flex flex-col gap-[4px]">
                <p className="m-0 text-[#9a96aa]">
                  <b className="text-[#f3efe7]">Dana</b> We get maybe sixty new patient calls a month.
                </p>
                <p className="m-0">
                  <b>Dana</b> Honestly a lot go to voicemail,{" "}
                  <mark className="rounded-[3px] bg-[rgba(253,204,92,.22)] px-[2px] text-[#f3efe7]">maybe 40 percent</mark>.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>
      <section className="p-[72px_0] [border-top:1px_solid_rgba(241,236,246,.10)]" id="screen">
        <div className="w grid grid-cols-[repeat(auto-fit,minmax(min(380px,100%),1fr))] gap-[56px] items-center">
          <div className="flex flex-col gap-[12px]">
            <div className="bg-transparent [border:1px_solid_rgba(241,236,246,.10)] rounded-[14px] p-[20px] sm:p-[32px] flex flex-col gap-[14px] justify-center">
              <p className="m-0 text-[13px] font-semibold text-[#9a96aa]">
                Brightside Dental, as you described it
              </p>
              <div className="grid grid-cols-1 gap-[8px] sm:grid-cols-[repeat(3,minmax(0,1fr))] sm:gap-[10px]">
                <div className="flex items-center justify-between gap-[10px] bg-[#16172a] [border:1px_solid_rgba(241,236,246,.10)] rounded-[10px] p-[10px_14px] sm:block sm:p-[12px]">
                  <p className="m-0 text-[12px] font-semibold text-[#9a96aa]">New-patient calls</p>
                  <p className="m-0 font-serif text-[22px] font-normal whitespace-nowrap sm:m-[2px_0_0] sm:text-[24px]">60 / mo</p>
                </div>
                <div className="flex items-center justify-between gap-[10px] bg-[#16172a] [border:1px_solid_rgba(241,236,246,.10)] rounded-[10px] p-[10px_14px] sm:block sm:p-[12px]">
                  <p className="m-0 text-[12px] font-semibold text-[#9a96aa]">Reach voicemail</p>
                  <p className="m-0 font-serif text-[22px] font-normal whitespace-nowrap sm:m-[2px_0_0] sm:text-[24px]">40%</p>
                </div>
                <div className="flex items-center justify-between gap-[10px] bg-[#16172a] [border:1px_solid_rgba(241,236,246,.10)] rounded-[10px] p-[10px_14px] sm:block sm:p-[12px]">
                  <p className="m-0 text-[12px] font-semibold text-[#9a96aa]">Average visit</p>
                  <p className="m-0 font-serif text-[22px] font-normal whitespace-nowrap sm:m-[2px_0_0] sm:text-[24px]">$210</p>
                </div>
              </div>
              <p className="m-0 text-[15px]">24 callers a month hear voicemail first.</p>
            </div>
          </div>
          <div className="flex flex-col gap-[14px] max-w-[470px]">
            <h2 className="m-0 font-serif text-[40px] leading-[1.08] font-normal tracking-[-0.03em]">
              Show them their own numbers
            </h2>
            <p className="m-0 text-[17px] text-[#9a96aa]">
              Turn on the bot's camera and the prospect sees their business as they described it. Seeing their
              own figures makes the gap plain without a pitch.
            </p>
            <ul className="m-[6px_0_0] p-0 list-none flex flex-col gap-[10px] text-[16px]">
              <li className="flex gap-[10px] items-start">
                <Check />
                <span>Only the numbers they said on the call</span>
              </li>
              <li className="flex gap-[10px] items-start">
                <Check />
                <span>Never your prices, estimates or coaching</span>
              </li>
              <li className="flex gap-[10px] items-start">
                <Check />
                <span>One switch on the co-pilot, off by default</span>
              </li>
            </ul>
          </div>
        </div>
      </section>
      <section className="p-[72px_0] [border-top:1px_solid_rgba(241,236,246,.10)]" id="after">
        <div className="w grid grid-cols-[repeat(auto-fit,minmax(min(380px,100%),1fr))] gap-[56px] items-center">
          <div className="flex flex-col gap-[14px] max-w-[470px]">
            <h2 className="m-0 font-serif text-[40px] leading-[1.08] font-normal tracking-[-0.03em]">
              Notes filed before your next call starts
            </h2>
            <p className="m-0 text-[17px] text-[#9a96aa]">
              When the call ends, Prepwon writes the summary: their goal, the numbers they gave, the leak, the
              offer you discussed and the next step. It goes to the contact in your CRM and to you in Slack.
            </p>
            <ul className="m-[6px_0_0] p-0 list-none flex flex-col gap-[10px] text-[16px]">
              <li className="flex gap-[10px] items-start">
                <Check />
                <span>GoHighLevel, HubSpot, Salesforce or FluentCRM</span>
              </li>
              <li className="flex gap-[10px] items-start">
                <Check />
                <span>Updates only the fields Prepwon owns</span>
              </li>
              <li className="flex gap-[10px] items-start">
                <Check />
                <span>Slack, Microsoft Teams or Telegram message</span>
              </li>
            </ul>
          </div>
          <div className="flex flex-col gap-[14px]">
            <div className="pn p-[20px] flex flex-col gap-[12px]">
              <div className="flex items-center gap-[10px] flex-wrap">
                <img
                  className="w-[24px] h-[24px] object-contain flex-none"
                  src="/logos/hubspot.svg"
                  alt="HubSpot"
                  width="24"
                  height="24"
                />
                <span className="font-semibold">Dana Reyes · Brightside Dental</span>
                <span className="chip ml-auto bg-[rgba(47,107,69,.18)] text-[#8fd1a6]">Note and 5 fields updated</span>
              </div>
              <div className="grid grid-cols-[repeat(2,minmax(0,1fr))] gap-[8px] text-[14px]">
                <div className="bg-transparent rounded-[8px] p-[10px_12px]">
                  <p className="m-0 text-[12px] font-semibold text-[#9a96aa]">Leads a month</p>
                  <p className="m-[2px_0_0] font-bold">60</p>
                </div>
                <div className="bg-transparent rounded-[8px] p-[10px_12px]">
                  <p className="m-0 text-[12px] font-semibold text-[#9a96aa]">Conversion</p>
                  <p className="m-[2px_0_0] font-bold">35%</p>
                </div>
                <div className="bg-transparent rounded-[8px] p-[10px_12px]">
                  <p className="m-0 text-[12px] font-semibold text-[#9a96aa]">Weakest number</p>
                  <p className="m-[2px_0_0] font-bold">Conversion</p>
                </div>
                <div className="bg-transparent rounded-[8px] p-[10px_12px]">
                  <p className="m-0 text-[12px] font-semibold text-[#9a96aa]">Offer discussed</p>
                  <p className="m-[2px_0_0] font-bold">Missed-call text back</p>
                </div>
              </div>
            </div>
            <div className="pn p-[16px_20px] flex gap-[12px] items-start">
              <img
                className="w-[26px] h-[26px] object-contain flex-none"
                src="/logos/slack.svg"
                alt="Slack"
                width="26"
                height="26"
              />
              <div className="text-[14px] leading-[1.5]">
                <p className="m-0 font-semibold">
                  Prepwon <span className="font-medium text-[#9a96aa]">11:04</span>
                </p>
                <p className="m-[2px_0_0]">
                  Call with Dana Reyes ended. Next step: send the text-back proposal by Friday. Notes are in
                  HubSpot.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>
      <section className="p-[72px_0] [border-top:1px_solid_rgba(241,236,246,.10)]" id="playbook">
        <div className="w grid grid-cols-[repeat(auto-fit,minmax(min(380px,100%),1fr))] gap-[56px] items-center">
          <div className="pn p-[20px] flex flex-col gap-[14px]">
            <div className="grid grid-cols-3 gap-[8px] [&>span]:justify-center [&>span]:text-center">
              <span className="chip bg-[#3b426d] text-[#fff] text-[13px] p-[6px_12px]">
                Services
              </span>
              <span className="chip bg-[rgba(255,255,255,.04)] text-[#f3efe7] text-[13px] p-[6px_12px]">
                Questions
              </span>
              <span className="chip bg-[rgba(255,255,255,.04)] text-[#f3efe7] text-[13px] p-[6px_12px]">Industries</span>
            </div>
            <div className="flex justify-between gap-[12px] p-[12px_0] [border-bottom:1px_solid_rgba(241,236,246,.10)] flex-wrap">
              <div>
                <p className="m-0 font-semibold">Missed-call text back</p>
                <p className="m-[2px_0_0] text-[14px] text-[#9a96aa]">Fixes: conversion</p>
              </div>
              <span className="font-mono text-[14px]">$1,500 setup</span>
            </div>
            <div className="flex justify-between gap-[12px] p-[12px_0] [border-bottom:1px_solid_rgba(241,236,246,.10)] flex-wrap">
              <div>
                <p className="m-0 font-semibold">Online booking</p>
                <p className="m-[2px_0_0] text-[14px] text-[#9a96aa]">Fixes: conversion, leads</p>
              </div>
              <span className="font-mono text-[14px]">$900 setup</span>
            </div>
            <div className="flex justify-between gap-[12px] p-[12px_0] [border-bottom:1px_solid_rgba(241,236,246,.10)] flex-wrap">
              <div>
                <p className="m-0 font-semibold">Review requests</p>
                <p className="m-[2px_0_0] text-[14px] text-[#9a96aa]">Fixes: leads</p>
              </div>
              <span className="font-mono text-[14px]">$300 / month</span>
            </div>
            <div className="flex justify-between gap-[12px] p-[12px_0] [border-bottom:1px_solid_rgba(241,236,246,.10)] flex-wrap">
              <div>
                <p className="m-0 font-semibold">Reactivation campaign</p>
                <p className="m-[2px_0_0] text-[14px] text-[#9a96aa]">Fixes: sales per customer</p>
              </div>
              <span className="font-mono text-[14px]">$1,200</span>
            </div>
            <span className="b bg self-start">Add a service</span>
          </div>
          <div className="flex flex-col gap-[14px] max-w-[470px]">
            <h2 className="m-0 font-serif text-[40px] leading-[1.08] font-normal tracking-[-0.03em]">
              Your services, your prices, your questions
            </h2>
            <p className="m-0 text-[17px] text-[#9a96aa]">
              Briefs and the co-pilot only suggest what is in your playbook. Add your services with what each
              one fixes and what it costs, and the questions you always ask before a call.
            </p>
            <ul className="m-[6px_0_0] p-0 list-none flex flex-col gap-[10px] text-[16px]">
              <li className="flex gap-[10px] items-start">
                <Check />
                <span>Each service names the number it fixes</span>
              </li>
              <li className="flex gap-[10px] items-start">
                <Check />
                <span>Industry playbooks with usual numbers and leaks</span>
              </li>
              <li className="flex gap-[10px] items-start">
                <Check />
                <span>One playbook shared by everyone on your team</span>
              </li>
            </ul>
          </div>
        </div>
      </section>
      <section className="p-[72px_0_88px]">
        <div className="w">
          <div className="bg-[#3b426d] text-[#fff] rounded-[20px] p-[48px] flex gap-[24px] flex-wrap items-center justify-between">
            <h2 className="m-0 font-serif text-[40px] leading-[1.08] font-normal tracking-[-0.03em] max-w-[640px]">
              Try it on the next call on your calendar.
            </h2>
            <Link className="b bp text-[#1e2033] min-h-[52px] p-[0_28px] text-[16px]" href="/start">
              Start free
            </Link>
          </div>
        </div>
      </section>
    </SiteShell>
  );
}
