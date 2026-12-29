import type { ReactNode } from "react";

/** A sheet lying on a picture's background. */
export const paper = "rounded-xl bg-white shadow-[0_10px_24px_-14px_rgb(0_0_0/.45)]";

/** A line of writing nobody needs to read. */
export const Line = ({ className }: { className: string }) => <span className={`block h-2 rounded-full bg-foreground/15 ${className}`} />;

/** Up to four things in one full row, each under its picture. One alone sits beside it. */
export function Pictured({ items }: { items: { title: string; text: string; id: string; picture: ReactNode }[] }) {
  const alone = items.length === 1;
  return (
    <div className={`mt-7 grid gap-8 md:gap-6 ${["", "", "md:grid-cols-2", "md:grid-cols-3", "md:grid-cols-2 lg:grid-cols-4"][items.length]}`}>
      {items.map((x) => (
        <div key={x.title} className={alone ? "grid gap-4 md:grid-cols-2 md:items-center md:gap-12" : ""}>
          <div aria-hidden="true" data-picture={x.id} className={`rounded-2xl bg-brand/10 ${items.length === 4 ? "h-60 p-6 lg:h-52 lg:p-5" : "h-60 p-6"}`}>
            {x.picture}
          </div>
          <div className="min-w-0">
            <h3 className={`mb-0 text-xl font-bold break-words ${alone ? "mt-0 md:text-3xl" : "mt-4"}`}>{x.title}</h3>
            <p className={`mt-1 mb-0 break-words whitespace-pre-line text-muted-foreground ${alone ? "md:mt-3 md:text-lg" : ""}`}>{x.text}</p>
          </div>
        </div>
      ))}
    </div>
  );
}
