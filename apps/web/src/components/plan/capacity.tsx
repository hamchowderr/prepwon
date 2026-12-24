import type { ProspectBlocks } from "@prepwon/domain";

type Capacity = NonNullable<ProspectBlocks["capacity"]>;

/** The most squares that still read as a picture. */
const MOST = 100;

/** How the room is drawn: one square each, or one for several when there are too many. */
export function squares({ room, empty }: Pick<Capacity, "room" | "empty">): { each: number; total: number; open: number[] } {
  const each = Math.ceil(room / MOST);
  const total = Math.ceil(room / each);
  const count = empty > 0 ? Math.min(total, Math.max(1, Math.round(empty / each))) : 0;
  // Spread through the picture, the way gaps fall through a week.
  return { each, total, open: Array.from({ length: count }, (_, i) => Math.floor(((i + 0.5) * total) / count)) };
}

/** Columns that end in a full row, with a small room drawn in bigger squares than a large one. */
export const columns = (total: number) => [5, 6, 7, 8, 9, 10].find((c) => total % c === 0 && total / c <= 5) ?? 10;

/** The squares themselves: the open ones outlined, and filled one after another as `filled` grows. */
export function Squares({ room, empty, filled, label }: { room: number; empty: number; filled: number; label: string }) {
  const { each, total, open } = squares({ room, empty });
  const now = new Set(open.slice(0, Math.round(filled / each)));
  const isOpen = new Set(open);
  const cols = columns(total);
  return (
    <div role="img" aria-label={label} className="grid gap-1 sm:gap-1.5" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
      {Array.from({ length: total }, (_, i) => (
        <span
          key={i}
          className={`rounded-[5px] border-2 transition-colors duration-300 ${cols < 8 ? "h-9 sm:h-11" : "h-6 sm:h-7"} ${now.has(i) ? "border-hot bg-hot" : isOpen.has(i) ? "border-dashed border-hot" : "border-transparent bg-primary-foreground/22"}`}
        />
      ))}
    </div>
  );
}

/** Everything they have room for, with the empty part outlined and filled as the slider moves. */
export function CapacityPicture({ capacity, filled }: { capacity: Capacity; filled: number }) {
  const { room, empty, unit } = capacity;
  const { each } = squares(capacity);
  return (
    <figure className="m-0">
      <Squares room={room} empty={empty} filled={filled} label={`${unit.per === "week" ? "A normal week: room" : "Room"} for ${room} ${unit.many}, ${empty - filled} of them empty`} />
      <figcaption className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-brand-soft">
        <span className="font-semibold text-primary-foreground">
          {empty} of {room} {unit.many} {unit.per === "week" ? "a week " : ""}sit empty
        </span>
        {each > 1 && <span>Each square is {each}</span>}
      </figcaption>
    </figure>
  );
}
