/** Half a year. */
const WEEKS = 26;

/** Half a year in squares: the weeks before a price is covered, the ones it can be covered in, and the ones after. Nothing when that is further off. */
export function Weeks({ first, last }: { first: number; last: number | null }) {
  if (first > WEEKS) return null;
  const end = last ?? WEEKS;
  return (
    <>
      <div aria-hidden="true" className="mt-4 grid grid-cols-13 gap-1">
        {Array.from({ length: WEEKS }, (_, i) => (
          <span key={i} className={`h-6 rounded-[4px] transition-colors duration-300 ${i + 1 < first ? "bg-border" : i + 1 <= end ? "bg-brand" : "bg-hot"}`} />
        ))}
      </div>
      <span className="mt-1.5 flex justify-between text-sm text-muted-foreground">
        <span>Week 1</span>
        <span>Week {WEEKS}</span>
      </span>
    </>
  );
}
