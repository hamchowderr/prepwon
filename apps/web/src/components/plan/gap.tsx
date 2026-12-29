import type { ProspectBlocks } from "@prepwon/domain";
import { UserRound } from "lucide-react";
import type { ReactNode } from "react";
import { H } from "@/components/plan/parts";
import { COLUMNS, columnsFor } from "@/lib/plan-layout";

type Blocks = Pick<ProspectBlocks, "leak" | "example" | "capacity">;

/** The most figures that can still be counted at a glance. */
const FIGURES = 48;
/** Figures in one row of half the page. */
const ROW = 8;

/** One drawing for each, with what they are. Alone it uses the whole row. */
function Count({ n, wide, draw, children }: { n: number; wide: boolean; draw: (i: number) => ReactNode; children: ReactNode }) {
  return (
    <figure className={`m-0 ${wide ? "flex flex-wrap items-center gap-x-6 gap-y-4" : ""}`}>
      <div aria-hidden="true" className={wide ? "flex max-w-full flex-wrap gap-1.5 *:w-9 md:*:w-11" : "grid grid-cols-8 gap-1.5"}>
        {Array.from({ length: n }, (_, i) => draw(i))}
      </div>
      <figcaption className={`text-lg ${wide ? "min-w-60 flex-1" : "mt-4"}`}>{children}</figcaption>
    </figure>
  );
}

/** What the owner said is in the way, in their words, and how many it is a week. */
export function Gap({ leak, example, capacity, words }: Blocks & { words: string | null }) {
  const quote = (text: string, from: string) => ({
    text,
    show: (big: boolean) => (
      <blockquote key={from} className="m-0 border-l-4 border-hot pl-4">
        <p className={`m-0 font-semibold break-words ${big ? "text-xl leading-snug md:text-2xl" : "text-lg"}`}>“{text}”</p>
        <footer className="mt-1 text-muted-foreground">{from}</footer>
      </blockquote>
    ),
  });
  const said = [
    ...(leak ? [quote(leak.quote, "You, on our call")] : []),
    ...(words ? [{ text: words, show: (big: boolean) => <p key="words" className={`m-0 break-words whitespace-pre-line ${big ? "text-xl" : "text-lg"}`}>{words}</p> }] : []),
    ...(example ? [quote(example.quote, "You, telling us about one time it happened")] : []),
  ];
  // A long quote reads across the page, never down a narrow column.
  const columns = said.some((s) => s.text.length > 160) ? 1 : columnsFor(said.map((s) => s.text));

  const people = leak?.count && leak.count <= FIGURES && capacity ? leak.count : 0;
  const open = people && capacity && capacity.empty > 0 && capacity.empty <= FIGURES ? capacity.empty : 0;
  // Side by side only when both end at about the same row.
  const pair = Boolean(people && open) && Math.abs(Math.ceil(people / ROW) - Math.ceil(open / ROW)) <= 1;
  return (
    <>
      <H>What Is In The Way</H>
      <div className={`mt-6 grid gap-x-12 gap-y-6 ${COLUMNS[columns]}`}>{said.map((x, i) => x.show(columns === 1 && i === 0))}</div>
      {people > 0 && leak ? (
        <div className={`mt-8 grid gap-x-12 gap-y-8 ${pair ? "md:grid-cols-2" : ""}`}>
          <Count n={people} wide={!pair} draw={(i) => <UserRound key={i} className="h-auto w-full max-w-11 fill-brand text-brand-text" strokeWidth={1.75} />}>
            <strong>About {people} a week</strong> {leak.what}.
          </Count>
          {open > 0 && capacity && (
            <Count n={open} wide={!pair} draw={(i) => <span key={i} className="aspect-square w-full max-w-11 rounded-lg border-3 border-dashed border-hot" />}>
              <strong>
                {open} {open === 1 ? capacity.unit.one : capacity.unit.many} a week
              </strong>{" "}
              {open === 1 ? "sits" : "sit"} empty.
            </Count>
          )}
        </div>
      ) : leak && capacity ? (
        <p className="mt-5 mb-0 text-lg">
          <strong>{leak.count ? `About ${leak.count} a week` : `${Math.round(leak.share * 100)}%`}</strong> {leak.what}.
        </p>
      ) : null}
    </>
  );
}
