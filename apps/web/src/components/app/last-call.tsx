import { fmt, type LastCall, NUMBER_NAMES, pageLine } from "@prepwon/domain";
import Link from "next/link";
import { LocalTime } from "./local-time";
import { Panel, PanelHead } from "./parts";

function Points({ title, items }: { title: string; items: string[] }) {
  if (!items.length) return null;
  return (
    <div>
      <h3 className="m-0 mb-1 text-sm font-bold text-pw-ink">{title}</h3>
      <ul className="m-0 flex list-disc flex-col gap-1 pl-5 text-sm text-pw-ink2">
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </div>
  );
}

/** What the last call with this prospect settled, at the top of the next call's report. */
export function LastCallPanel({ last }: { last: LastCall }) {
  const page = last.page && pageLine(last.page);
  return (
    <Panel aria-labelledby="last-call-title">
      <PanelHead
        id="last-call-title"
        title="Last Call"
        aside={
          <Link href={`/app/report/${last.bookingId}`} className="font-bold underline">
            <LocalTime iso={last.at} />
          </Link>
        }
      />
      <div className="flex flex-col gap-4 px-5 pb-5">
        {(last.goal || page) && (
          <p className="m-0 text-sm text-pw-ink2">
            {last.goal && (
              <>
                <strong className="text-pw-ink">Goal:</strong> {last.goal}{" "}
              </>
            )}
            {page}
          </p>
        )}
        <div className="grid gap-x-8 gap-y-4 empty:hidden md:auto-cols-fr md:grid-flow-col">
          <Points title="Agreed" items={last.agreed} />
          <Points title="Still Open" items={last.open} />
          <Points title="They Already Answered" items={last.answered.map((a) => a.answer)} />
        </div>
        {last.numbers.length > 0 && (
          <dl className="m-0 flex flex-wrap gap-x-8 gap-y-3 border-t border-pw-line pt-4">
            {last.numbers.map((n) => (
              <div key={n.key}>
                <dt className="text-xs font-bold text-pw-ink3">{NUMBER_NAMES[n.key]}</dt>
                <dd className="m-0 text-xl font-bold text-pw-ink tabular-nums">{fmt(n.key, n.value)}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>
    </Panel>
  );
}
