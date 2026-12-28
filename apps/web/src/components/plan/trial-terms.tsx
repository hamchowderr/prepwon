import { amountsText, type PriceLine } from "@prepwon/domain";

/** What a trial is, in the agency's own words: what counts as working, what comes after, and the full price it stands in for. */
export function TrialTerms({ line, className }: { line: PriceLine; className: string }) {
  const { trial } = line;
  if (!trial) return null;
  const full = amountsText(line, "");
  const terms = [
    ["Trial", `${trial.days} ${trial.days === 1 ? "day" : "days"} from when you accept`],
    ["It works when", trial.works],
    ["Afterwards", trial.after],
    ...(full ? [["Full price", full]] : []),
  ];
  return (
    <span className={`mt-1 block ${className}`}>
      {terms.map(([name, value]) => (
        <span key={name} className="block">
          <strong className="font-semibold">{name}:</strong> {value}
        </span>
      ))}
    </span>
  );
}
