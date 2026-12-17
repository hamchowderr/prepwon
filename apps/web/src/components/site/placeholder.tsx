/** A dashed box for a price or limit that is not set yet. Screen readers hear "to be announced". */
export function Placeholder({ label }: { label: "PRICE" | "N" }) {
  return (
    <span className="inline-block rounded-[6px] [border:1.5px_dashed_#858396] p-[0_8px] font-mono text-[0.8em] text-[#5e5c6e]">
      <span aria-hidden="true">{label}</span>
      <span className="sr-only">
        {label === "PRICE" ? "price to be announced" : "number to be announced"}
      </span>
    </span>
  );
}
