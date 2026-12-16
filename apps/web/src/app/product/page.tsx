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
    <SiteShell tone="day" current="/product">
      <section className="p-[72px_0_56px]">
        <div className="wrap flex flex-col gap-[20px] max-w-[900px] text-center items-center">
          <p className="m-0 text-[15px] font-extrabold text-[#6b2f22]">Product</p>
          <h1 className="m-0 font-serif text-[56px] leading-[1.05] font-semibold tracking-[-0.015em]">
            One tool from booking to follow-up.
          </h1>
          <p className="m-0 text-[19px] text-[#5e5c6e] max-w-[680px]">
            Prepwon researches the business, audits its website against your services, helps you on the call
            and files the notes. Each part works on its own, and they share what they learn.
          </p>
          <p className="m-0 text-[13px] text-[#5e5c6e]">Businesses and numbers on this page are samples.</p>
          <nav className="flex gap-[10px] flex-wrap justify-center mt-[8px]" aria-label="On this page">
            <a className="btn sec text-[14px]" href="#brief">
              Pre-call brief
            </a>
            <a className="btn sec text-[14px]" href="#bot">
              Notetaker
            </a>
            <a className="btn sec text-[14px]" href="#copilot">
              Live co-pilot
            </a>
            <a className="btn sec text-[14px]" href="#screen">
              Their screen
            </a>
            <a className="btn sec text-[14px]" href="#after">
              After the call
            </a>
            <a className="btn sec text-[14px]" href="#playbook">
              Playbooks
            </a>
          </nav>
        </div>
      </section>
      <section className="p-[72px_0] [border-top:1px_solid_#d9d4e6]" id="brief">
        <div className="wrap grid grid-cols-[repeat(auto-fit,minmax(min(380px,100%),1fr))] gap-[56px] items-center">
          <div className="flex flex-col gap-[14px] max-w-[470px]">
            <p className="m-0 text-[15px] font-extrabold text-[#6b2f22]">Pre-call brief</p>
            <h2 className="m-0 font-serif text-[38px] leading-[1.1] font-semibold">
              Know where they lose money before you say hello
            </h2>
            <p className="m-0 text-[17px] text-[#5e5c6e]">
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
          <div className="card overflow-hidden">
            <div className="p-[16px_20px] [border-bottom:1px_solid_#d9d4e6] flex gap-[10px] items-center flex-wrap">
              <span className="font-extrabold">Your services, scored for Brightside Dental</span>
              <span className="chip ml-auto bg-[#e9e2f2] text-[#3b426d]">Dental playbook</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full [border-collapse:collapse] min-w-[440px]">
                <thead>
                  <tr className="bg-[#f6f0e4]">
                    <th
                      className="text-left p-[10px_12px] text-[12px] font-extrabold text-[#5e5c6e]"
                      scope="col"
                    >
                      Service
                    </th>
                    <th
                      className="text-left p-[10px_12px] text-[12px] font-extrabold text-[#5e5c6e]"
                      scope="col"
                    >
                      Need
                    </th>
                    <th
                      className="text-left p-[10px_12px] text-[12px] font-extrabold text-[#5e5c6e]"
                      scope="col"
                    >
                      Could bring in
                    </th>
                    <th
                      className="text-left p-[10px_12px] text-[12px] font-extrabold text-[#5e5c6e]"
                      scope="col"
                    >
                      Your price
                    </th>
                  </tr>
                </thead>
                <tbody>
                  <tr className="bg-[#eef6f0]">
                    <th
                      className="text-left p-[11px_12px] font-extrabold text-[14px] [border-bottom:1px_solid_#e6e1ee]"
                      scope="row"
                    >
                      Missed-call text back
                    </th>
                    <td className="p-[11px_12px] [border-bottom:1px_solid_#e6e1ee]" aria-label="Need 5 of 5">
                      <i className="inline-block w-[10px] h-[10px] rounded-[2px] mr-[3px] bg-[#2f6b45]" />
                      <i className="inline-block w-[10px] h-[10px] rounded-[2px] mr-[3px] bg-[#2f6b45]" />
                      <i className="inline-block w-[10px] h-[10px] rounded-[2px] mr-[3px] bg-[#2f6b45]" />
                      <i className="inline-block w-[10px] h-[10px] rounded-[2px] mr-[3px] bg-[#2f6b45]" />
                      <i className="inline-block w-[10px] h-[10px] rounded-[2px] mr-[3px] bg-[#2f6b45]" />
                    </td>
                    <td className="p-[11px_12px] [border-bottom:1px_solid_#e6e1ee] font-mono text-[13px]">
                      $4,200 / mo
                    </td>
                    <td className="p-[11px_12px] [border-bottom:1px_solid_#e6e1ee] font-mono text-[13px]">
                      $1,500 setup
                    </td>
                  </tr>
                  <tr>
                    <th
                      className="text-left p-[11px_12px] font-extrabold text-[14px] [border-bottom:1px_solid_#e6e1ee]"
                      scope="row"
                    >
                      Online booking
                    </th>
                    <td className="p-[11px_12px] [border-bottom:1px_solid_#e6e1ee]" aria-label="Need 4 of 5">
                      <i className="inline-block w-[10px] h-[10px] rounded-[2px] mr-[3px] bg-[#2f6b45]" />
                      <i className="inline-block w-[10px] h-[10px] rounded-[2px] mr-[3px] bg-[#2f6b45]" />
                      <i className="inline-block w-[10px] h-[10px] rounded-[2px] mr-[3px] bg-[#2f6b45]" />
                      <i className="inline-block w-[10px] h-[10px] rounded-[2px] mr-[3px] bg-[#2f6b45]" />
                      <i className="inline-block w-[10px] h-[10px] rounded-[2px] mr-[3px] bg-[#d9d4e6]" />
                    </td>
                    <td className="p-[11px_12px] [border-bottom:1px_solid_#e6e1ee] font-mono text-[13px]">
                      $2,600 / mo
                    </td>
                    <td className="p-[11px_12px] [border-bottom:1px_solid_#e6e1ee] font-mono text-[13px]">
                      $900 setup
                    </td>
                  </tr>
                  <tr>
                    <th
                      className="text-left p-[11px_12px] font-extrabold text-[14px] [border-bottom:1px_solid_#e6e1ee]"
                      scope="row"
                    >
                      Review requests
                    </th>
                    <td className="p-[11px_12px] [border-bottom:1px_solid_#e6e1ee]" aria-label="Need 3 of 5">
                      <i className="inline-block w-[10px] h-[10px] rounded-[2px] mr-[3px] bg-[#2f6b45]" />
                      <i className="inline-block w-[10px] h-[10px] rounded-[2px] mr-[3px] bg-[#2f6b45]" />
                      <i className="inline-block w-[10px] h-[10px] rounded-[2px] mr-[3px] bg-[#2f6b45]" />
                      <i className="inline-block w-[10px] h-[10px] rounded-[2px] mr-[3px] bg-[#d9d4e6]" />
                      <i className="inline-block w-[10px] h-[10px] rounded-[2px] mr-[3px] bg-[#d9d4e6]" />
                    </td>
                    <td className="p-[11px_12px] [border-bottom:1px_solid_#e6e1ee] font-mono text-[13px]">
                      $1,100 / mo
                    </td>
                    <td className="p-[11px_12px] [border-bottom:1px_solid_#e6e1ee] font-mono text-[13px]">
                      $300 / mo
                    </td>
                  </tr>
                  <tr>
                    <th
                      className="text-left p-[11px_12px] font-extrabold text-[14px] [border-bottom:1px_solid_#e6e1ee]"
                      scope="row"
                    >
                      Reactivation campaign
                    </th>
                    <td className="p-[11px_12px] [border-bottom:1px_solid_#e6e1ee]" aria-label="Need 2 of 5">
                      <i className="inline-block w-[10px] h-[10px] rounded-[2px] mr-[3px] bg-[#2f6b45]" />
                      <i className="inline-block w-[10px] h-[10px] rounded-[2px] mr-[3px] bg-[#2f6b45]" />
                      <i className="inline-block w-[10px] h-[10px] rounded-[2px] mr-[3px] bg-[#d9d4e6]" />
                      <i className="inline-block w-[10px] h-[10px] rounded-[2px] mr-[3px] bg-[#d9d4e6]" />
                      <i className="inline-block w-[10px] h-[10px] rounded-[2px] mr-[3px] bg-[#d9d4e6]" />
                    </td>
                    <td className="p-[11px_12px] [border-bottom:1px_solid_#e6e1ee] font-mono text-[13px]">
                      Ask on the call
                    </td>
                    <td className="p-[11px_12px] [border-bottom:1px_solid_#e6e1ee] font-mono text-[13px]">
                      $1,200
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
            <div className="p-[14px_20px] text-[14px] text-[#5e5c6e] bg-[#fbf6ee]">
              Need is scored by code from quoted findings. A service with no proof becomes a question and
              never scores above half.
            </div>
          </div>
        </div>
      </section>
      <section className="p-[72px_0] [border-top:1px_solid_#d9d4e6]" id="bot">
        <div className="wrap grid grid-cols-[repeat(auto-fit,minmax(min(380px,100%),1fr))] gap-[56px] items-center">
          <div className="card p-[22px] flex flex-col gap-[16px]">
            <div className="flex gap-[10px] flex-wrap">
              <span className="inline-flex items-center gap-[8px] [border:1px_solid_#d9d4e6] rounded-[10px] p-[8px_12px] text-[14px] font-bold bg-[#e9e2f2]">
                <img
                  className="w-[22px] h-[22px] object-contain flex-none"
                  src="/logos/zoom.svg"
                  alt="Zoom"
                  width="22"
                  height="22"
                />
                Zoom
              </span>
              <span className="inline-flex items-center gap-[8px] [border:1px_solid_#d9d4e6] rounded-[10px] p-[8px_12px] text-[14px] font-bold">
                <img
                  className="w-[22px] h-[22px] object-contain flex-none"
                  src="/logos/google-meet.svg"
                  alt="Google Meet"
                  width="22"
                  height="22"
                />
                Google Meet
              </span>
              <span className="inline-flex items-center gap-[8px] [border:1px_solid_#d9d4e6] rounded-[10px] p-[8px_12px] text-[14px] font-bold">
                <img
                  className="w-[22px] h-[22px] object-contain flex-none"
                  src="/logos/microsoft-teams.svg"
                  alt="Microsoft Teams"
                  width="22"
                  height="22"
                />
                Microsoft Teams
              </span>
              <span className="inline-flex items-center gap-[8px] [border:1px_solid_#d9d4e6] rounded-[10px] p-[8px_12px] text-[14px] font-bold">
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
            <span className="text-[13px] font-extrabold text-[#5e5c6e]">Meeting link</span>
            <div className="flex gap-[10px] flex-wrap">
              <span className="[flex:1_1_240px] flex min-h-[44px] items-center overflow-hidden rounded-[8px] [border:1px_solid_#858396] bg-[#fffefa] p-[0_12px] text-[16px] whitespace-nowrap text-[#1e2033]">
                https://us02web.zoom.us/j/8412…
              </span>
              <span className="btn pri">Send the notetaker</span>
            </div>
            <div className="flex gap-[12px] items-center [border-top:1px_solid_#e6e1ee] pt-[14px] flex-wrap">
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
            <p className="m-0 text-[15px] font-extrabold text-[#6b2f22]">Notetaker</p>
            <h2 className="m-0 font-serif text-[38px] leading-[1.1] font-semibold">
              Send it to any call, or to all of them
            </h2>
            <p className="m-0 text-[17px] text-[#5e5c6e]">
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
      <section className="p-[72px_0] [border-top:1px_solid_#d9d4e6]" id="copilot">
        <div className="wrap grid grid-cols-[repeat(auto-fit,minmax(min(380px,100%),1fr))] gap-[56px] items-center">
          <div className="flex flex-col gap-[14px] max-w-[470px]">
            <p className="m-0 text-[15px] font-extrabold text-[#6b2f22]">Live co-pilot</p>
            <h2 className="m-0 font-serif text-[38px] leading-[1.1] font-semibold">
              Your next question, while they are still talking
            </h2>
            <p className="m-0 text-[17px] text-[#5e5c6e]">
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
                <span>All money math done by code, never guessed</span>
              </li>
            </ul>
          </div>
          <div className="bg-[#1e2033] rounded-[16px] overflow-hidden text-[#f1ecf6]">
            <div className="flex items-center gap-[14px] p-[14px_18px] [border-bottom:1px_solid_#3b426d] flex-wrap text-[14px]">
              <span className="flex items-center gap-[8px] font-mono font-bold">
                <i className="w-[9px] h-[9px] rounded-full bg-[#e5484d]" aria-hidden="true" />
                LIVE 14:32
              </span>
              <span className="font-extrabold">
                Dana Reyes <span className="font-medium opacity-[.75]">· Brightside Dental</span>
              </span>
              <span className="ml-auto flex gap-[6px] flex-wrap">
                <span className="text-[12px] font-extrabold p-[5px_10px] rounded-full bg-[rgba(255,255,255,.08)]">
                  Goal ✓
                </span>
                <span className="text-[12px] font-extrabold p-[5px_10px] rounded-full bg-[#fdcc5c] text-[#1e2033]">
                  Leak
                </span>
                <span className="text-[12px] font-extrabold p-[5px_10px] rounded-full bg-[rgba(255,255,255,.08)] text-[rgba(241,236,246,.75)]">
                  Numbers
                </span>
                <span className="text-[12px] font-extrabold p-[5px_10px] rounded-full bg-[rgba(255,255,255,.08)] text-[rgba(241,236,246,.75)]">
                  Offer
                </span>
              </span>
            </div>
            <div className="p-[18px] flex flex-col gap-[14px]">
              <div className="bg-[#3b426d] rounded-[14px] p-[18px_20px] flex flex-col gap-[8px]">
                <p className="m-0 text-[12px] font-extrabold text-[#fdcc5c]">Ask next</p>
                <p className="m-0 font-serif text-[25px] leading-[1.18] font-semibold">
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
                <span className="font-serif text-[24px] font-semibold text-[#b9e6c8]">+$4,200 / mo</span>
              </div>
              <div className="bg-[#fffefa] text-[#1e2033] rounded-[12px] p-[12px_14px] text-[14px] leading-[1.5] flex flex-col gap-[4px]">
                <p className="m-0 text-[#5e5c6e]">
                  <b className="text-[#1e2033]">Dana</b> We get maybe sixty new patient calls a month.
                </p>
                <p className="m-0">
                  <b>Dana</b> Honestly a lot go to voicemail,{" "}
                  <mark className="bg-[#fdeab0]">maybe 40 percent</mark>.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>
      <section className="p-[72px_0] [border-top:1px_solid_#d9d4e6]" id="screen">
        <div className="wrap grid grid-cols-[repeat(auto-fit,minmax(min(380px,100%),1fr))] gap-[56px] items-center">
          <div className="flex flex-col gap-[12px]">
            <div className="bg-[#fbf6ee] [border:1px_solid_#d9d4e6] rounded-[14px] p-[32px] flex flex-col gap-[14px] justify-center">
              <p className="m-0 text-[13px] font-extrabold text-[#5e5c6e]">
                Brightside Dental, as you described it
              </p>
              <div className="grid grid-cols-[repeat(3,minmax(0,1fr))] gap-[10px]">
                <div className="bg-[#fffefa] [border:1px_solid_#d9d4e6] rounded-[10px] p-[12px]">
                  <p className="m-0 text-[12px] font-extrabold text-[#5e5c6e]">New-patient calls</p>
                  <p className="m-[2px_0_0] font-serif text-[24px] font-semibold">60 / mo</p>
                </div>
                <div className="bg-[#fffefa] [border:1px_solid_#d9d4e6] rounded-[10px] p-[12px]">
                  <p className="m-0 text-[12px] font-extrabold text-[#5e5c6e]">Reach voicemail</p>
                  <p className="m-[2px_0_0] font-serif text-[24px] font-semibold">40%</p>
                </div>
                <div className="bg-[#fffefa] [border:1px_solid_#d9d4e6] rounded-[10px] p-[12px]">
                  <p className="m-0 text-[12px] font-extrabold text-[#5e5c6e]">Average visit</p>
                  <p className="m-[2px_0_0] font-serif text-[24px] font-semibold">$210</p>
                </div>
              </div>
              <p className="m-0 text-[15px]">24 callers a month hear voicemail first.</p>
            </div>
            <p className="m-0 text-[14px] text-[#5e5c6e] text-center">
              What the prospect sees on the bot's camera: only the numbers they said.
            </p>
          </div>
          <div className="flex flex-col gap-[14px] max-w-[470px]">
            <p className="m-0 text-[15px] font-extrabold text-[#6b2f22]">Their screen</p>
            <h2 className="m-0 font-serif text-[38px] leading-[1.1] font-semibold">
              Show them their own numbers
            </h2>
            <p className="m-0 text-[17px] text-[#5e5c6e]">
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
      <section className="p-[72px_0] [border-top:1px_solid_#d9d4e6]" id="after">
        <div className="wrap grid grid-cols-[repeat(auto-fit,minmax(min(380px,100%),1fr))] gap-[56px] items-center">
          <div className="flex flex-col gap-[14px] max-w-[470px]">
            <p className="m-0 text-[15px] font-extrabold text-[#6b2f22]">After the call</p>
            <h2 className="m-0 font-serif text-[38px] leading-[1.1] font-semibold">
              Notes filed before your next call starts
            </h2>
            <p className="m-0 text-[17px] text-[#5e5c6e]">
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
            <div className="card p-[20px] flex flex-col gap-[12px]">
              <div className="flex items-center gap-[10px] flex-wrap">
                <img
                  className="w-[24px] h-[24px] object-contain flex-none"
                  src="/logos/hubspot.svg"
                  alt="HubSpot"
                  width="24"
                  height="24"
                />
                <span className="font-extrabold">Dana Reyes · Brightside Dental</span>
                <span className="chip ml-auto bg-[#eef6f0] text-[#2f6b45]">Note and 5 fields updated</span>
              </div>
              <div className="grid grid-cols-[repeat(2,minmax(0,1fr))] gap-[8px] text-[14px]">
                <div className="bg-[#fbf6ee] rounded-[8px] p-[10px_12px]">
                  <p className="m-0 text-[12px] font-extrabold text-[#5e5c6e]">Leads a month</p>
                  <p className="m-[2px_0_0] font-bold">60</p>
                </div>
                <div className="bg-[#fbf6ee] rounded-[8px] p-[10px_12px]">
                  <p className="m-0 text-[12px] font-extrabold text-[#5e5c6e]">Conversion</p>
                  <p className="m-[2px_0_0] font-bold">35%</p>
                </div>
                <div className="bg-[#fbf6ee] rounded-[8px] p-[10px_12px]">
                  <p className="m-0 text-[12px] font-extrabold text-[#5e5c6e]">Weakest number</p>
                  <p className="m-[2px_0_0] font-bold">Conversion</p>
                </div>
                <div className="bg-[#fbf6ee] rounded-[8px] p-[10px_12px]">
                  <p className="m-0 text-[12px] font-extrabold text-[#5e5c6e]">Offer discussed</p>
                  <p className="m-[2px_0_0] font-bold">Missed-call text back</p>
                </div>
              </div>
            </div>
            <div className="card p-[16px_20px] flex gap-[12px] items-start">
              <img
                className="w-[26px] h-[26px] object-contain flex-none"
                src="/logos/slack.svg"
                alt="Slack"
                width="26"
                height="26"
              />
              <div className="text-[14px] leading-[1.5]">
                <p className="m-0 font-extrabold">
                  Prepwon <span className="font-medium text-[#5e5c6e]">11:04</span>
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
      <section className="p-[72px_0] [border-top:1px_solid_#d9d4e6]" id="playbook">
        <div className="wrap grid grid-cols-[repeat(auto-fit,minmax(min(380px,100%),1fr))] gap-[56px] items-center">
          <div className="card p-[20px] flex flex-col gap-[14px]">
            <div className="flex gap-[8px] flex-wrap">
              <span className="chip bg-[#3b426d] text-[#fff] text-[13px] p-[6px_12px]">
                Services and prices
              </span>
              <span className="chip bg-[#e9e2f2] text-[#1e2033] text-[13px] p-[6px_12px]">
                Pre-call questions
              </span>
              <span className="chip bg-[#e9e2f2] text-[#1e2033] text-[13px] p-[6px_12px]">Industries</span>
            </div>
            <div className="flex justify-between gap-[12px] p-[12px_0] [border-bottom:1px_solid_#e6e1ee] flex-wrap">
              <div>
                <p className="m-0 font-extrabold">Missed-call text back</p>
                <p className="m-[2px_0_0] text-[14px] text-[#5e5c6e]">Fixes: conversion</p>
              </div>
              <span className="font-mono text-[14px]">$1,500 setup</span>
            </div>
            <div className="flex justify-between gap-[12px] p-[12px_0] [border-bottom:1px_solid_#e6e1ee] flex-wrap">
              <div>
                <p className="m-0 font-extrabold">Online booking</p>
                <p className="m-[2px_0_0] text-[14px] text-[#5e5c6e]">Fixes: conversion, leads</p>
              </div>
              <span className="font-mono text-[14px]">$900 setup</span>
            </div>
            <div className="flex justify-between gap-[12px] p-[12px_0] [border-bottom:1px_solid_#e6e1ee] flex-wrap">
              <div>
                <p className="m-0 font-extrabold">Review requests</p>
                <p className="m-[2px_0_0] text-[14px] text-[#5e5c6e]">Fixes: leads</p>
              </div>
              <span className="font-mono text-[14px]">$300 / month</span>
            </div>
            <div className="flex justify-between gap-[12px] p-[12px_0] [border-bottom:1px_solid_#e6e1ee] flex-wrap">
              <div>
                <p className="m-0 font-extrabold">Reactivation campaign</p>
                <p className="m-[2px_0_0] text-[14px] text-[#5e5c6e]">Fixes: sales per customer</p>
              </div>
              <span className="font-mono text-[14px]">$1,200</span>
            </div>
            <span className="btn sec self-start">Add a service</span>
          </div>
          <div className="flex flex-col gap-[14px] max-w-[470px]">
            <p className="m-0 text-[15px] font-extrabold text-[#6b2f22]">Playbooks</p>
            <h2 className="m-0 font-serif text-[38px] leading-[1.1] font-semibold">
              Your services, your prices, your questions
            </h2>
            <p className="m-0 text-[17px] text-[#5e5c6e]">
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
        <div className="wrap">
          <div className="bg-[#3b426d] text-[#fff] rounded-[20px] p-[48px] flex gap-[24px] flex-wrap items-center justify-between">
            <h2 className="m-0 font-serif text-[38px] leading-[1.1] font-semibold max-w-[640px]">
              Try it on the next call on your calendar.
            </h2>
            <Link className="btn pri min-h-[52px] p-[0_28px] text-[16px]" href="/start">
              Start free
            </Link>
          </div>
        </div>
      </section>
    </SiteShell>
  );
}
