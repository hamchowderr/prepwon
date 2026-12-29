import type { ReactNode } from "react";
import { besidePicture, COLUMNS, columnsFor } from "@/lib/plan-layout";

/** A sheet lying on a picture's background. */
export const paper = "rounded-xl bg-white shadow-[0_10px_24px_-14px_rgb(0_0_0/.45)]";

/** A line of writing nobody needs to read. */
export const Line = ({ className }: { className: string }) => <span className={`block h-2 rounded-full bg-foreground/15 ${className}`} />;

/** Up to four things in one full row, each under its picture. One alone, or ones of very different lengths, sit beside theirs. */
export function Pictured({ items }: { items: { title: string; text: string; id: string; picture: ReactNode }[] }) {
  const columns = columnsFor(items.map((x) => x.text));
  const beside = columns === 1;
  return (
    <div className={`mt-7 grid gap-8 md:gap-6 ${COLUMNS[columns]}`}>
      {items.map((x) => (
        <div key={x.title} className={beside ? besidePicture : ""}>
          <div aria-hidden="true" data-picture={x.id} className={`rounded-2xl bg-brand/10 ${columns === 4 ? "h-60 p-6 lg:h-52 lg:p-5" : "h-60 p-6"}`}>
            {x.picture}
          </div>
          <div className="min-w-0">
            <h3 className={`mb-0 text-xl font-bold break-words ${beside ? "mt-0 md:text-3xl" : "mt-4"}`}>{x.title}</h3>
            <p className={`mt-1 mb-0 break-words whitespace-pre-line text-muted-foreground ${beside ? "md:mt-3 md:text-lg" : ""}`}>{x.text}</p>
          </div>
        </div>
      ))}
    </div>
  );
}
