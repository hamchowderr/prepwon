"use client";

import Link from "next/link";
import { useState } from "react";
import { Chip, Logo, PageTitle, Panel, PanelHead, SampleNote } from "@/components/app/parts";
import { Switch } from "@/components/ui/switch";
import { TOOLS } from "@/lib/integrations";
import { AGENDA } from "@/lib/sample";
import { cn } from "@/lib/utils";

const RULES = [
  { id: "booked", title: "Booked sales calls only", body: "Bots join events booked through your booking tool or CRM." },
  {
    id: "outside",
    title: "Any meeting with someone outside the company",
    body: "Recommended for reps who also book by email.",
  },
  { id: "manual", title: "Only meetings I turn on", body: "Nothing joins unless you flip it on below." },
];

const SETTINGS = [
  "Skip meetings with only my team",
  "Join 1 minute early",
  "Leave if not let in after 10 minutes",
  "Read the website when a call is booked",
];

/** Which booked calls get a bot (Calendar.html). Calendars connect through the meeting-bot service, which comes next. */
export function CalendarView() {
  const [rule, setRule] = useState("outside");
  const [bots, setBots] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(AGENDA.flatMap((d) => d.items.map((i) => [i.title, i.bot]))),
  );

  return (
    <div className="flex flex-col gap-5 px-5 py-6 sm:px-8">
      <PageTitle
        title="Calendar"
        lede="Bots join the calls on your calendars by the rule you pick. Turn any one call on or off."
      />
      <SampleNote>Sample agenda. Your own calls show here once a calendar is connected.</SampleNote>
      <div className="grid gap-5 xl:grid-cols-[24rem_minmax(0,1fr)]">
        <div className="flex flex-col gap-4">
          <Panel>
            <PanelHead title="Your calendars" />
            <p className="m-0 px-5 pb-3 text-sm text-pw-ink2">
              Bookings from your booking tool land on these calendars, so bots find them here. Each rep connects their own.
            </p>
            {[TOOLS.googleCalendar, TOOLS.outlookCalendar].map((tool) => (
              <div key={tool.name} className="flex items-center gap-3 border-t border-pw-line px-5 py-3">
                <Logo src={tool.logo} alt="" />
                <div className="flex-1 leading-tight">
                  <p className="m-0 text-sm font-bold text-pw-ink">{tool.name}</p>
                  <p className="m-0 text-xs text-pw-ink3">Signs in with your {tool.name.split(" ")[0]} account</p>
                </div>
                <Chip>Coming next</Chip>
              </div>
            ))}
            <p className="m-0 border-t border-pw-line px-5 py-3 text-xs text-pw-ink3">
              Calendar sign-in is being built. Until then, <Link href="/app/live" className="underline">send a bot by link</Link>.
            </p>
          </Panel>

          <Panel>
            <PanelHead title="Which calls get a bot" />
            <div className="flex flex-col gap-2 px-5 pb-5" role="radiogroup" aria-label="Which calls get a bot">
              {RULES.map((r) => (
                <label
                  key={r.id}
                  className={cn(
                    "flex cursor-pointer gap-3 rounded-[10px] border border-pw-line p-3",
                    rule === r.id && "border-2 border-pw-accent bg-pw-hl",
                  )}
                >
                  <input
                    type="radio"
                    name="rule"
                    value={r.id}
                    checked={rule === r.id}
                    onChange={() => setRule(r.id)}
                    className="mt-1 accent-[var(--pw-accent)]"
                  />
                  <span>
                    <span className="block text-sm font-bold text-pw-ink">{r.title}</span>
                    <span className="block text-xs text-pw-ink2">{r.body}</span>
                  </span>
                </label>
              ))}
            </div>
          </Panel>

          <Panel>
            <PanelHead title="Every scheduled bot" />
            <ul className="m-0 flex list-none flex-col gap-3 px-5 pb-5">
              {SETTINGS.map((s) => (
                <li key={s} className="flex items-center justify-between gap-3 text-sm text-pw-ink">
                  <label htmlFor={`set-${s}`}>{s}</label>
                  <Switch id={`set-${s}`} defaultChecked />
                </li>
              ))}
            </ul>
          </Panel>
        </div>

        <Panel className="self-start overflow-hidden">
          <PanelHead title="Next 2 days" aside={`${Object.values(bots).filter(Boolean).length} bots scheduled`} />
          {AGENDA.map((day) => (
            <div key={day.day}>
              <p className="m-0 bg-pw-panel px-5 py-2 text-xs font-bold tracking-[0.08em] text-pw-warn uppercase">{day.day}</p>
              <ul className="m-0 list-none p-0">
                {day.items.map((item) => {
                  const on = bots[item.title] ?? false;
                  const id = `bot-${item.title}`;
                  return (
                    <li
                      key={item.title}
                      className={cn(
                        "grid grid-cols-[1fr_auto] items-center gap-3 border-t border-pw-line px-5 py-3 sm:grid-cols-[8rem_1fr_auto]",
                        !on && "bg-pw-panel/50",
                      )}
                    >
                      <span className="font-mono text-xs text-pw-ink2 max-sm:col-span-2">{item.time}</span>
                      <span className="leading-tight">
                        <span className="block text-sm font-bold text-pw-ink">{item.title}</span>
                        <span className="text-xs text-pw-ink3">
                          {item.detail}
                          {item.note && <span className="font-bold text-pw-warn underline"> · {item.note}</span>}
                        </span>
                      </span>
                      <span className="flex items-center gap-2">
                        <label htmlFor={id} className="text-xs font-semibold text-pw-ink2">
                          {on ? "Bot joins" : "No bot"}
                        </label>
                        <Switch
                          id={id}
                          checked={on}
                          disabled={Boolean(item.note)}
                          onCheckedChange={(v) => setBots((b) => ({ ...b, [item.title]: v }))}
                        />
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </Panel>
      </div>
    </div>
  );
}
