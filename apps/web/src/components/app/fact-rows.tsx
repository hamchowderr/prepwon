import { cn } from "@/lib/utils";

/** Rows with a line between them that share out the height their card has, so a card with less to say than the one beside it has no blank area. Put it in a flex column. */
export const rowList = "m-0 flex grow list-none flex-col p-0 text-sm *:grow *:border-t *:border-pw-line *:py-1.5 *:first:border-t-0";

/** The longest text that sits beside its name in a narrow card. */
const SHORT = 24;

/** What a card knows, one fact in a row: its name, then what it says. A list of texts goes one to a line. In a narrow card a short text sits beside its name, a longer one under it. */
export function FactRows({ rows }: { rows: { label: string; text: string | string[] }[] }) {
  return (
    <div className="@container flex grow flex-col">
      <dl className={rowList}>
        {rows.map(({ label, text }) => (
          <div key={label} className={cn("grid content-center gap-x-4 @sm:grid-cols-[8.5rem_minmax(0,1fr)] @sm:items-center", typeof text === "string" && text.length <= SHORT && "@max-sm:grid-cols-[auto_auto] @max-sm:justify-between")}>
            <dt className="font-bold text-pw-ink">{label}</dt>
            <dd className="m-0 flex flex-col gap-1 text-pw-ink2">
              {[text].flat().map((t) => (
                <span key={t} className="line-clamp-3 break-words">
                  {t}
                </span>
              ))}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
