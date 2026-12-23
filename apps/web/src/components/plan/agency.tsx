import type { PageLook } from "@prepwon/domain";

/** Who the page is from: their logo, or their initial and name, and who to ask. Sits on the main colour. */
export function AgencyBar({ name, look }: { name: string; look: PageLook | null }) {
  const logo = look?.logo ?? null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
      <span className="flex min-w-0 items-center gap-3 text-lg font-bold">
        {logo ? (
          <span className={`flex-none rounded-lg p-2 ${logo.onDark ? "bg-[#16211f]" : "bg-white"}`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={logo.src} alt={logo.wide ? name : ""} className="block h-9 w-auto max-w-52 object-contain" />
          </span>
        ) : (
          <span aria-hidden="true" className="grid size-10 flex-none place-items-center rounded-lg bg-white font-extrabold text-brand-text">
            {name.trim().charAt(0).toUpperCase()}
          </span>
        )}
        {!logo?.wide && <span className="min-w-0 break-words">{name}</span>}
      </span>
      {(look?.contactName || look?.contactEmail) && (
        <span className="grid min-w-0 leading-snug sm:text-right">
          {look.contactName && <span className="font-semibold">{look.contactName}</span>}
          {look.contactEmail && (
            <a href={`mailto:${look.contactEmail}`} className="text-brand-soft underline underline-offset-4 [overflow-wrap:anywhere]">
              {look.contactEmail}
            </a>
          )}
        </span>
      )}
    </div>
  );
}
