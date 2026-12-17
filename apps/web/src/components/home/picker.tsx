import { cn } from "@/lib/utils";
import { DEFAULT_INDUSTRY, INDUSTRIES, type Industry, type IndustryId } from "./industries";

/**
 * The industry picker works without JavaScript: one hidden radio group at the
 * page root, labels anywhere on the page, and CSS (`.root:has(#ind-x:checked)`
 * in globals.css) that shows the matching `.x-<id>` blocks.
 */
export function IndustryRadios() {
  return (
    <>
      {INDUSTRIES.map((ind) => (
        <input
          key={ind.id}
          type="radio"
          name="ind"
          id={`ind-${ind.id}`}
          className="sr"
          defaultChecked={ind.id === DEFAULT_INDUSTRY}
          aria-label={ind.label}
        />
      ))}
    </>
  );
}

export function IndustryIcon({ id }: { id: IndustryId }) {
  return (
    <svg
      className={cn("ic flex-none", `ic-${id}`)}
      width="18"
      height="18"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {id === "dental" && (
        <path d="M6.2 3.2c1.4 0 2.2.7 3.8.7s2.4-.7 3.8-.7c2 0 3.2 1.7 3.2 4 0 2.5-1 3.6-1.5 5.6-.5 2.2-.6 4.9-2 4.9-1.6 0-1.4-4.2-3.5-4.2s-1.9 4.2-3.5 4.2c-1.4 0-1.5-2.7-2-4.9C4 10.8 3 9.7 3 7.2c0-2.3 1.2-4 3.2-4z" />
      )}
      {id === "hvac" && (
        <>
          <circle cx="10" cy="10" r="1.6" />
          <path d="M10 8.4C9 5.5 9.6 3 11.6 3c1.9 0 2.2 2.6-.4 5.6M11.4 10.8c3 .6 4.9 2.4 3.9 4.1-1 1.7-3.3.6-4.6-3.1M8.6 10.8c-2 2.3-4.5 3-5.4 1.3-1-1.7 1.1-3.2 5-2.9" />
        </>
      )}
      {id === "law" && (
        <>
          <path d="M10 3v14M6 17h8M4 6h12" />
          <path d="M4 6l-2 5c0 1.2 1 2 2 2s2-.8 2-2L4 6zM16 6l-2 5c0 1.2 1 2 2 2s2-.8 2-2l-2-5z" />
        </>
      )}
      {id === "spa" && (
        <>
          {/* Lotus: one centre petal and two side petals on a base line. */}
          <path d="M10 4c1.8 2 2.6 4.2 2.6 6.4S11.5 15 10 16c-1.5-1-2.6-3.4-2.6-5.6S8.2 6 10 4z" />
          <path d="M10 16c-2.6-.2-5.6-1.8-6.8-5.2 1.6-.3 3 0 4.3.6M10 16c2.6-.2 5.6-1.8 6.8-5.2-1.6-.3-3 0-4.3.6" />
          <path d="M5 17.5h10" />
        </>
      )}
    </svg>
  );
}

/** A row of industry labels, e.g. "Sample prospect: [Dental] [HVAC] [Law] [Med Spa]". */
export function IndustryPicker({ label }: { label: string }) {
  return (
    <div className="flex flex-col gap-[8px]">
      <span className="ml text-[11px]">{label}</span>
      <div className="grid max-w-[720px] grid-cols-2 gap-[8px] sm:grid-cols-4">
        {INDUSTRIES.map((ind) => (
          <label
            key={ind.id}
            htmlFor={`ind-${ind.id}`}
            className={cn("pk justify-center whitespace-nowrap", `pk-${ind.id}`)}
          >
            <IndustryIcon id={ind.id} />
            {ind.label}
          </label>
        ))}
      </div>
    </div>
  );
}

/** Renders `children` once per industry; CSS shows only the picked one. */
export function PerIndustry({
  children,
  className,
}: {
  children: (industry: Industry) => React.ReactNode;
  className?: string;
}) {
  return (
    <>
      {INDUSTRIES.map((ind) => (
        <div key={ind.id} className={cn("x", `x-${ind.id}`, className)}>
          {children(ind)}
        </div>
      ))}
    </>
  );
}
