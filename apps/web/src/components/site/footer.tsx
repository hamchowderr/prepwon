import Link from "next/link";
import { FOOTER_COLUMNS, type SiteLink } from "@/lib/site";
import { Logo, type Tone } from "./logo";

const YEAR = 2026;

function FooterLink({ link, className }: { link: SiteLink; className?: string }) {
  if (link.external || link.href.startsWith("#")) {
    return (
      <a href={link.href} className={className}>
        {link.label}
      </a>
    );
  }
  return (
    <Link href={link.href} className={className}>
      {link.label}
    </Link>
  );
}

/** Full footer: logo and line, then Product / Who it's for / Company columns. */
export function SiteFooter({ tone }: { tone: Tone }) {
  if (tone === "night") {
    return (
      <footer className="overflow-hidden [border-top:1px_solid_rgba(241,236,246,.10)] p-[64px_0_0]">
        <div className="w nl grid grid-cols-2 gap-[28px_24px] md:grid-cols-[1.4fr_1fr_1.3fr_1fr] md:gap-[40px]">
          <div className="col-span-2 flex max-w-[300px] flex-col gap-[14px] md:col-span-1">
            <Logo tone="night" />
            <p className="m-0 text-[14.5px] leading-[1.6] text-[#9a96aa]">
              Research, a Live Co-Pilot and the Follow-Up for Every Booked Sales Call.
            </p>
          </div>
          {FOOTER_COLUMNS.map((col) => (
            <div
              key={col.title}
              data-footer-col
              className={
                col.links.length > 3
                  ? "flex flex-col gap-[12px] max-md:order-last max-md:col-span-2 max-md:grid max-md:grid-cols-2 max-md:gap-x-[24px]"
                  : "flex flex-col gap-[12px]"
              }
            >
              <h2 className="m-[0_0_4px] text-[13px] font-semibold text-[#f2b89a] max-md:col-span-2">
                {col.title}
              </h2>
              {col.links.map((link) => (
                <FooterLink
                  key={link.label}
                  link={link}
                  className="self-start px-0! py-[6px]! text-[14.5px] text-[#9a96aa] no-underline"
                />
              ))}
            </div>
          ))}
        </div>
        <div className="w mt-[48px] flex flex-wrap justify-between gap-[12px] [border-top:1px_solid_rgba(241,236,246,.10)] pt-[20px] text-[13.5px] text-[#9a96aa]">
          <span>Made by Otaku Solutions</span>
          <span>© {YEAR} Otaku Solutions</span>
        </div>
        <p
          aria-hidden="true"
          data-wordmark
          className="wm m-[28px_auto_0] w-fit px-[0.06em] pb-[0.12em] text-center font-serif text-[clamp(88px,24vw,300px)] leading-[1] tracking-[-0.06em]"
        >
          Prepwon
        </p>
      </footer>
    );
  }
  return (
    <footer className="ft bg-[#1e2033] p-[56px_0_32px] text-[#e9e2f2]">
      <div className="wrap flex flex-col gap-[40px]">
        <div className="grid grid-cols-3 gap-[24px] md:grid-cols-[1.4fr_1fr_1.3fr_1fr] md:gap-[32px]">
          <div className="col-span-3 flex max-w-[300px] flex-col gap-[12px] md:col-span-1">
            <Logo tone="day" wordClassName="text-[24px] text-[#fff]" />
            <p className="m-0 text-[15px] leading-[1.5] text-[#c9c3d8]">
              Research, a Live Co-Pilot and the Follow-Up for Every Booked Sales Call.
            </p>
          </div>
          {FOOTER_COLUMNS.map((col) => (
            <div key={col.title} className="flex flex-col gap-[10px]">
              <h2 className="m-[0_0_4px] text-[13px] font-extrabold text-[#f2b89a]">{col.title}</h2>
              {col.links.map((link) => (
                <FooterLink key={link.label} link={link} />
              ))}
            </div>
          ))}
        </div>
        <div className="flex flex-wrap justify-between gap-[12px] [border-top:1px_solid_#3b426d] pt-[20px] text-[14px] text-[#c9c3d8]">
          <span>Made by Otaku Solutions</span>
          <span>© {YEAR} Otaku Solutions</span>
        </div>
      </div>
    </footer>
  );
}
