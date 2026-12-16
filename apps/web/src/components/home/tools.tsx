import Link from "next/link";
import { ToolLogo } from "@/components/site/tool-logo";
import { TOOL_GROUPS } from "@/lib/integrations";

/** "Works with the tools your team already uses": a strip of real logos per kind of tool. */
export function Tools() {
  return (
    <section className="p-[0_0_130px]">
      <div className="w flex flex-col gap-[48px]">
        <div className="flex flex-wrap items-end justify-between gap-[32px]">
          <h2 className="h2">
            Works with the tools
            <br />
            <span>your team already uses.</span>
          </h2>
          <Link href="/integrations" className="text-[15px] text-[#f2b89a] no-underline">
            How each one connects →
          </Link>
        </div>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(260px,100%),1fr))] gap-x-[24px] gap-y-[32px] [border-top:1px_solid_rgba(241,236,246,.10)] pt-[32px]">
          {TOOL_GROUPS.map((group) => (
            <div key={group.title} className="flex flex-col gap-[12px]">
              <span className="ml text-[11px] text-[#f3efe7]">{group.title}</span>
              <span className="text-[14px] text-[#9a96aa]">{group.does}</span>
              <ul className="m-[4px_0_0] flex list-none flex-col gap-[8px] p-0">
                {group.tools.map((t) => (
                  <li
                    key={t.name}
                    className="flex items-center gap-[10px] rounded-[12px] [border:1px_solid_rgba(241,236,246,.10)] bg-[rgba(255,255,255,.02)] p-[12px_14px] text-[14px] text-[#f3efe7]"
                  >
                    <ToolLogo src={t.logo} alt="" />
                    {t.name}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
