import type { AuditComparison, ProspectBlocks } from "@prepwon/domain";

type Row = NonNullable<ProspectBlocks["compare"]>[number];

/** What their place on the line means, in one or two sentences. */
export function standingNote({ standing, top }: Pick<Row, "standing" | "top">): string {
  if (standing === "ahead") return "You already do better than most here, so this is not where we start.";
  const best = top === null ? "" : " The top tenth show how much room is left.";
  return standing === "usual" ? `You are about where most are.${best}` : `Most do better here, so there is ground to gain.${best}`;
}

/** What a row says under its line. */
type Drawn = Pick<Row, "id" | "name" | "theirs" | "usual" | "top" | "better"> & { seconds?: boolean; mark: string; note: string; from: string; source?: string };

const fromRow = (r: Row): Drawn => ({ ...r, mark: "Usual", note: standingNote(r), from: `Usual: ${r.who}, ${r.year}` });

/** An audit's own comparison, with a link to the page the other number is on. */
export function fromAudit(c: AuditComparison): Drawn {
  const seconds = c.unit === "seconds";
  return {
    ...c,
    top: null,
    seconds,
    mark: seconds ? "Good" : "Usual",
    note: seconds ? (c.standing === "behind" ? "Slower than what Google counts as good." : "Within what Google counts as good.") : standingNote({ standing: c.standing, top: null }),
    from: `${seconds ? "Good" : "Usual"}: ${c.who}`,
  };
}

const pct = (n: number) => `${Number((n * 100).toFixed(1))}%`;

/** One share on a line, beside what is usual. */
function Scale({ row }: { row: Drawn }) {
  const text = (n: number) => (row.seconds ? `${n} s` : pct(n));
  const marks: [string, number][] = [[row.mark, row.usual], ...(row.top === null ? [] : [["Top tenth", row.top] as [string, number]])];
  const values = [row.theirs, ...marks.map(([, n]) => n)];
  // The line runs a little past the numbers on it, so near ones can still be told apart.
  const low = row.seconds ? 0 : Math.max(0, Math.min(...values) - 0.3);
  const high = row.seconds ? Math.max(...values) * 1.2 : Math.min(1, Math.max(...values) + 0.12);
  const at = (n: number) => ((n - low) / (high - low)) * 100;
  const toward = (n: number) => (at(n) > 80 ? "right-0" : at(n) < 20 ? "left-0" : "left-1/2 -translate-x-1/2");
  // Two labels under the line would meet when their marks are close: the first then ends at its mark.
  const close = marks.length > 1 && Math.abs(at(marks[1]![1]) - at(marks[0]![1])) < 45;
  // The far one of two close labels sits at the end of the line, so it never runs past it.
  const label = (name: string, n: number) => `${name}, ${text(n)}`;
  const first = row.better === "higher" ? 0 : 1;
  const far = close && at(marks[1 - first]![1]) > 65 ? marks[1 - first] : null;
  return (
    <div>
      <h3 className="m-0 text-xl font-bold">{row.name}</h3>
      <div aria-hidden="true" className="relative mt-11 mb-11 h-3 rounded-full bg-border">
        <span className="absolute inset-y-0 left-0 rounded-full bg-brand" style={{ width: `${at(row.theirs)}%` }} />
        <span className="absolute bottom-6 h-0" style={{ left: `${at(row.theirs)}%` }}>
          <span className={`absolute bottom-0 text-lg font-bold whitespace-nowrap text-brand-text ${toward(row.theirs)}`}>You, {text(row.theirs)}</span>
        </span>
        <span className="absolute top-1/2 size-6 -translate-1/2 rounded-full border-4 border-white bg-brand shadow" style={{ left: `${at(row.theirs)}%` }} />
        {marks.map(([name, n], i) => (
          <span key={name} className="absolute top-0 h-7 w-0.5 bg-foreground" style={{ left: `${at(n)}%` }}>
            {marks[i] !== far && <span className={`absolute top-7 text-sm whitespace-nowrap ${close ? (i === first ? "right-0" : "left-0") : toward(n)}`}>{label(name, n)}</span>}
          </span>
        ))}
        {far && <span className="absolute top-7 right-0 text-sm whitespace-nowrap">{label(...far)}</span>}
      </div>
      <p className="m-0 text-muted-foreground">
        <span className="sr-only">
          You: {text(row.theirs)}. {marks.map(([name, n]) => `${name}: ${text(n)}.`).join(" ")}{" "}
        </span>
        {row.note}
      </p>
      <p className="mt-1.5 mb-0 text-sm text-muted-foreground">
        {row.source ? (
          <a href={row.source} target="_blank" rel="noreferrer noopener" className="underline underline-offset-4">
            {row.from}
          </a>
        ) : (
          row.from
        )}
      </p>
    </div>
  );
}

export function Compare({ rows }: { rows: Row[] }) {
  return <Scales rows={rows.map(fromRow)} />;
}

/** Two to a row, with the last of an odd number across the whole of its own. */
export function Scales({ rows }: { rows: Drawn[] }) {
  return (
    <div className={`mt-7 grid gap-9 md:gap-12 ${rows.length > 1 ? "md:grid-cols-2 md:[&>*:last-child:nth-child(odd)]:col-span-2" : ""} ${rows.length === 3 ? "lg:grid-cols-3 lg:[&>*:last-child:nth-child(odd)]:col-span-1" : ""}`}>
      {rows.map((r) => (
        <Scale key={r.id} row={r} />
      ))}
    </div>
  );
}
