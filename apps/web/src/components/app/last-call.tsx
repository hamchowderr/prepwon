import { fmt, type LastCall, NUMBER_NAMES, pageLine } from "@prepwon/domain";
import Link from "next/link";
import { LocalTime } from "./local-time";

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

/** What the last call with this prospect settled, in a side panel of the next call's report. */
export function LastCallDetails({ last }: { last: LastCall }) {
  const page = last.page && pageLine(last.page);
  return (
    <>
      <Link href={`/app/report/${last.bookingId}`} className="self-start text-sm font-bold text-pw-ink underline">
        <LocalTime iso={last.at} />
      </Link>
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
      <Points title="Agreed" items={last.agreed} />
      <Points title="Still Open" items={last.open} />
      <Points title="They Already Answered" items={last.answered.map((a) => a.answer)} />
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
    </>
  );
}
