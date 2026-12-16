"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";
import { filterPlaybooks, type Industry, type Lever } from "./industries";
import { IndustryPicker, PerIndustry } from "./picker";

const FILTERS: { label: string; lever?: Lever }[] = [
  { label: "All" },
  { label: "Leads", lever: "leads" },
  { label: "Conversion", lever: "conversion" },
  { label: "Transactions", lever: "transactions" },
  { label: "Average sale", lever: "average sale" },
  { label: "Margin", lever: "margin" },
];

function PlaybookCard({ playbook }: { playbook: Industry["playbooks"][number] }) {
  const added = playbook.price !== undefined;
  return (
    <li
      className={cn(
        "pn flex flex-col gap-[12px] rounded-[16px] p-[20px]",
        added && "[border-color:rgba(242,184,154,.45)] [box-shadow:0_30px_80px_-40px_rgba(242,184,154,.45)]",
      )}
    >
      <div className="flex items-center justify-between gap-[10px]">
        <span className="ml text-[10.5px] text-[#f2b89a]">Fixes {playbook.lever}</span>
        <span className="font-mono text-[11px] text-[#9a96aa]">{playbook.questions} questions</span>
      </div>
      <h3 className="m-0 font-serif text-[26px] leading-[1.1] font-normal tracking-[-0.03em]">
        {playbook.name}
      </h3>
      <span className="text-[14px] text-[#9a96aa]">{playbook.audience}</span>
      <div className="mt-auto flex min-h-[44px] items-center justify-between gap-[10px] [border-top:1px_solid_rgba(241,236,246,.10)] pt-[12px]">
        <div className="flex flex-col gap-[2px]">
          <span className="ml text-[10px]">Your price</span>
          {added ? (
            <div
              className="typ overflow-hidden font-mono text-[15px] whitespace-nowrap text-[#f3efe7] [border-right:2px_solid_#f2b89a]"
              style={{
                width: `${playbook.price!.length}ch`,
                ["--w" as string]: `${playbook.price!.length}ch`,
              }}
            >
              {playbook.price}
            </div>
          ) : (
            <span className="text-[14px] text-[#9a96aa]">Set your price</span>
          )}
        </div>
        <span className={cn("b min-h-[38px] p-[0_14px] text-[13px]", added ? "bp text-[#1e2033]" : "bg")}>
          {added ? "Added ✓" : "Add"}
        </span>
      </div>
    </li>
  );
}

/** "Start from a playbook": sample playbooks per industry, filterable by the number each one fixes. */
export function Playbooks() {
  const [lever, setLever] = useState<Lever | undefined>(undefined);
  return (
    <section className="p-[0_0_130px]">
      <div className="w flex flex-col gap-[44px]">
        <div className="flex flex-wrap items-end justify-between gap-[32px]">
          <h2 className="h2">
            Start from a playbook.
            <br />
            <span>Set your own price.</span>
          </h2>
          <p className="m-0 max-w-[380px] text-[16px] leading-[1.6] text-[#9a96aa]">
            Each playbook holds the offer, the leak it fixes and the questions to ask. Add the ones you sell,
            put in your price, and Prepwon starts suggesting them on calls.
          </p>
        </div>
        <IndustryPicker label="Playbooks for:" />
        <div role="group" aria-label="Filter playbooks" className="flex flex-wrap gap-[8px]">
          {FILTERS.map((f) => {
            const on = f.lever === lever;
            return (
              <button
                key={f.label}
                type="button"
                aria-pressed={on}
                onClick={() => setLever(f.lever)}
                className={cn(
                  "b min-h-[40px] cursor-pointer p-[0_16px] [font:inherit] text-[14px]",
                  on ? "bp [border-width:0] text-[#1e2033]" : "bg [border-width:1px]",
                )}
              >
                {f.label}
              </button>
            );
          })}
        </div>
        <PerIndustry>
          {(ind) => {
            const shown = filterPlaybooks(ind.playbooks, lever);
            return shown.length > 0 ? (
              <ul className="m-0 grid list-none grid-cols-[repeat(auto-fit,minmax(min(320px,100%),1fr))] gap-[16px] p-0">
                {shown.map((p) => (
                  <PlaybookCard key={p.name} playbook={p} />
                ))}
              </ul>
            ) : (
              <p className="m-0 text-[15px] text-[#9a96aa]">
                No sample {ind.label.toLowerCase()} playbook fixes {lever} yet. You can write your own.
              </p>
            );
          }}
        </PerIndustry>
        <p className="ml m-0 text-[11px]">Sample playbooks · edit any of them, or write your own</p>
      </div>
    </section>
  );
}
