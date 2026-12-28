import { orgLibrary } from "@prepwon/db";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { primaryAction } from "@/components/app/parts";
import { fillLastRow, library } from "@/lib/playbooks";
import { services } from "@/lib/server/services";
import { requireOrg } from "@/lib/server/session";
import { cn } from "@/lib/utils";
import { Skip, SetupFrame } from "../setup-frame";
import { addIndustries } from "./actions";

export const metadata: Metadata = { title: "Who You Sell To" };
export const dynamic = "force-dynamic";

/** Setup's third step: each industry picked adds its playbook. */
export default async function SetupIndustriesPage() {
  const { org } = await requireOrg();
  if (org.role !== "owner") redirect("/app");
  const { control } = await services();
  const items = library([], await orgLibrary(await control.openOrgDb(org.id)).playbooks()).playbooks;

  return (
    <SetupFrame
      step="Industries"
      title="Who You Sell To"
      lede="Pick your prospects' industries. Each one adds a playbook with that industry's usual numbers, which your reports start from."
    >
      <form action={addIndustries} aria-label="Industries you sell to" className="flex flex-col gap-6">
        <ul className="m-0 grid list-none auto-rows-fr grid-cols-2 gap-2 p-0 sm:grid-cols-4">
          {items.map((item, i) => (
            <li key={item.id} className={fillLastRow(i, items.length)}>
              <label
                className={cn(
                  "flex h-full min-h-12 cursor-pointer items-center gap-2.5 rounded-pw-8 border border-pw-line bg-pw-surface px-3 py-2 text-sm leading-tight font-semibold text-pw-ink transition-colors hover:bg-pw-hl",
                  "has-checked:border-pw-accent has-checked:bg-pw-hl has-disabled:cursor-default has-focus-visible:ring-2 has-focus-visible:ring-pw-accent",
                )}
              >
                <input type="checkbox" name="template" value={item.id} defaultChecked={item.added} disabled={item.added} className="size-4 shrink-0 accent-pw-accent dark:scheme-dark" />
                {item.name}
              </label>
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap gap-3">
          <button type="submit" className={primaryAction}>
            Save And Continue
          </button>
          <Skip to="/app/setup/calendar" />
        </div>
      </form>
    </SetupFrame>
  );
}
