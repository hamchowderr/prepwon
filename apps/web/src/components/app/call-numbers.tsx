import { fmt, money, NUMBER_QUESTIONS } from "@prepwon/domain";
import { CallFunnel, SystemChecks } from "@/components/app/call-funnel";
import { FitList } from "@/components/app/fit-list";
import { ManualWork } from "@/components/app/manual-work";
import { NumberIcon } from "@/components/app/number-icon";
import { NumberStrip } from "@/components/app/number-strip";
import { Chip } from "@/components/app/parts";
import { capacityName, LEVER_NAMES, NUMBER_NAMES } from "@/lib/levers";
import type { RepView } from "@/lib/live";
import { cn } from "@/lib/utils";

const label = "m-0 text-xs font-bold tracking-[0.08em] whitespace-nowrap uppercase";
const card = "overflow-hidden rounded-pw-14 border border-pw-line bg-pw-surface";

/** The prospect's numbers as they say them: the five, then the rest the call has brought up. Beside the question it shows the five and one sum. */
export function CallNumbers({ view: v, toHear }: { view: RepView; toHear: number }) {
  const blocks = (compact: boolean) => [
    // The value sits right before what it is, and the words beside it fill the row: theirs, or the question that gets the number.
    <ul key="board" className={cn(card, "m-0 grid list-none grow grid-cols-[auto_minmax(0,1fr)] p-0")} data-testid="board">
      {v.board.map((b) => (
        <li key={b.lever} data-lever={b.lever} className={cn("col-span-full grid grid-cols-subgrid items-center gap-x-3 border-t border-pw-line px-3 py-2 sm:gap-x-4 sm:px-4 first:border-t-0 fit-short:py-1", b.weakest && "bg-pw-hl")}>
          <span className={cn("font-serif text-xl leading-tight sm:text-2xl text-pw-ink tabular-nums", compact && "fit:text-[2rem] fit-short:text-xl fit-tall:text-5xl")} data-testid="board-value">
            {b.value != null ? fmt(b.lever, b.value) : "?"}
          </span>
          <span className="min-w-0">
            <span className={cn("flex items-center gap-2 text-sm leading-tight font-bold text-pw-ink", compact && "fit:text-base fit-short:text-sm fit-tall:text-2xl")}>
              <NumberIcon of={b.lever} small />
              {LEVER_NAMES[b.lever]}
              {b.value != null && <Chip tone={b.said ? "accent" : "plain"}>{b.said ? "Said" : "Est"}</Chip>}
            </span>
            <span className={cn("mt-1 block text-sm leading-snug break-words text-pw-ink2 fit-short:mt-0.5 fit-short:text-xs", compact && "fit:line-clamp-2 fit:text-base fit-tall:text-xl")} data-testid="board-words">
              {b.said ? `“${v.said[b.lever]?.quote}”` : <><b className="text-pw-accent">Ask</b> “{NUMBER_QUESTIONS[b.lever]}”</>}
            </span>
          </span>
        </li>
      ))}
    </ul>,
    v.funnel && <CallFunnel key="funnel" funnel={v.funnel} compact={compact} />,
    (v.base.length > 0 || v.pastCustomers) && (
      <section key="base">
        <h2 className={cn(label, "mb-1.5 text-pw-ink2")}>Customers They Already Have</h2>
        <div className={card}>
          <NumberStrip
            data-testid="base"
            cells={[
              ...v.base.map((b) => ({ key: b.key, icon: b.key, name: NUMBER_NAMES[b.key], value: b.value != null ? fmt(b.key, b.value) : null, said: b.said })),
              ...(v.pastCustomers ? [{ key: "past", icon: "past" as const, name: "Past Customers", value: `${v.pastCustomers.low.toLocaleString("en-US")} to ${v.pastCustomers.high.toLocaleString("en-US")}`, said: false }] : []),
            ]}
          />
          {v.pastCustomers && (
            <p className="m-0 border-t border-pw-line px-3 py-1 text-xs text-pw-ink2" data-testid="past-from">
              Past customers: {v.pastCustomers.years} {v.pastCustomers.years === 1 ? "year" : "years"} in business × {v.pastCustomers.said ? "the customers a year they said" : "the usual customers a year"}
            </p>
          )}
        </div>
      </section>
    ),
    v.capacity && (
      <section key="capacity">
        <h2 className={cn(label, "mb-1.5 text-pw-ink2")}>Room For More Work</h2>
        <div className={card}>
          <NumberStrip
            data-testid="capacity"
            cells={v.capacity.rows.map((r) => ({ key: r.key, icon: r.key, name: capacityName(r.key, v.capacity!.unit), value: r.value === null ? null : r.key === "worth" ? money(r.value) : r.value.toLocaleString("en-US"), said: true }))}
          />
          {v.capacity.sums?.monthly ? (
            <p className="m-0 border-t border-pw-line px-3 py-1 text-xs text-pw-ink2">The empty ones would bring in about {money(v.capacity.sums.monthly)} a month, before costs.</p>
          ) : null}
        </div>
      </section>
    ),
    v.work && <ManualWork key="work" work={v.work} compact={compact} />,
    v.checks.length > 0 && <SystemChecks key="checks" checks={v.checks} />,
  ];

  // Beside the question only the five and the one sum that says most now; the panel holds them all.
  const [board, ...rest] = blocks(true).filter(Boolean);
  const sum = [v.funnel && "funnel", v.work && "work", v.capacity && "capacity"].find(Boolean);
  const beside = rest.find((b) => (b as React.ReactElement).key === sum);
  return (
    <FitList
      heading={
        <h2 className={label}>
          Their Five Numbers
          {toHear > 0 && <span className="font-normal tracking-normal normal-case"> · {toHear} Still To Hear</span>}
        </h2>
      }
      title="Their Numbers"
      more="All Numbers"
      always={!!v.funnel?.gap || !!v.work || rest.length > 1}
      full={blocks(false)}
      className="min-w-0 flex-1"
      listClassName="flex flex-col gap-2.5 flex-1 *:shrink-0"
    >
      {board}
      {beside}
    </FitList>
  );
}
