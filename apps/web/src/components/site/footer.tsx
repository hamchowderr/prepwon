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
        <div className="w nl grid grid-cols-2 gap-[40px] md:grid-cols-[1.4fr_1fr_1.3fr_1fr]">
          <div className="col-span-2 flex max-w-[300px] flex-col gap-[14px] md:col-span-1">
            <Logo tone="night" />
            <p className="m-0 text-[14.5px] leading-[1.6] text-[#9a96aa]">
              Research, a live co-pilot and the follow-up for every booked sales call.
            </p>
          </div>
          {FOOTER_COLUMNS.map((col) => (
            <div key={col.title} className="flex flex-col gap-[12px]">
              <h2 className="m-[0_0_4px] font-mono text-[11px] font-normal tracking-[.1em] text-[#f2b89a] uppercase">
                {col.title}
              </h2>
              {col.links.map((link) => (
                <FooterLink
                  key={link.label}
                  link={link}
                  className="text-[14.5px] text-[#9a96aa] no-underline"
                />
              ))}
            </div>
          ))}
        </div>
        <div className="w mt-[48px] flex flex-wrap justify-between gap-[12px] [border-top:1px_solid_rgba(241,236,246,.10)] pt-[20px] text-[13.5px] text-[#9a96aa]">
          <span>Prepwon is made by Otaku Solutions.</span>
          <span>© {YEAR} Otaku Solutions</span>
        </div>
        <p
          aria-hidden="true"
          className="m-[24px_0_-40px] bg-[linear-gradient(180deg,rgba(243,239,231,.10),rgba(243,239,231,0)_85%)] bg-clip-text text-center font-serif text-[clamp(110px,22vw,300px)] leading-[.9] tracking-[-0.07em] text-transparent [-webkit-background-clip:text]"
        >
          Prepwon
        </p>
      </footer>
    );
  }
  return (
    <footer className="ft bg-[#1e2033] p-[56px_0_32px] text-[#e9e2f2]">
      <div className="wrap flex flex-col gap-[40px]">
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(180px,100%),1fr))] gap-[32px]">
          <div className="flex max-w-[300px] flex-col gap-[12px]">
            <Logo tone="day" wordClassName="text-[24px] text-[#fff]" />
            <p className="m-0 text-[15px] leading-[1.5] text-[#c9c3d8]">
              Research, audits and a live co-pilot for every booked sales call.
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
          <span>Prepwon is made by Otaku Solutions.</span>
          <span>© {YEAR} Otaku Solutions</span>
        </div>
      </div>
    </footer>
  );
}
