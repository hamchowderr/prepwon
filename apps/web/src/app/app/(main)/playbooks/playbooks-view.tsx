import type { OrgPlaybook, OrgService } from "@prepwon/db";
import { CategoryTag } from "@/components/app/category-tag";
import { PageTitle, Panel, PanelHead, pageFrame } from "@/components/app/parts";
import { CATEGORY_COLORS } from "@/lib/levers";
import { byCategory, byName, kindsLine, library, priceLabel, usualNumbers } from "@/lib/playbooks";
import { cn } from "@/lib/utils";
import { addPlaybook, addService, removePlaybook, removeService } from "./actions";
import { AddDialog } from "./add-dialog";
import { DetailsRow } from "./details-row";
import { ServiceField } from "./service-field";
import { TrialForm } from "./trial-form";

const list = "m-0 grid list-none px-2 pb-2 sm:px-3";
const empty = "m-0 px-4 pb-4 text-sm text-pw-ink2 sm:px-5";

/** What the company sells and who it sells to, one line each. A line opens its details; the shared lists open from Add. */
export function PlaybooksView({ services, playbooks, owner }: { services: OrgService[]; playbooks: OrgPlaybook[]; owner: boolean }) {
  const all = library(services, playbooks);
  return (
    <div className={pageFrame}>
      <PageTitle title="Playbooks" lede="Your services and prices, and the industries you sell to. Every report uses them." />
      {!owner && <p className="m-0 text-sm text-pw-ink2">Only owners change services, prices and industries.</p>}

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel aria-labelledby="services-title">
          <PanelHead
            id="services-title"
            title="Services You Sell"
            className="items-center"
            aside={
              owner && (
                <AddDialog
                  label="Add Service"
                  title="Add Services"
                  description="Pick what you sell. Colors show what each service improves."
                  items={all.services}
                  action={addService}
                  primary={services.length === 0}
                />
              )
            }
          />
          {services.length === 0 ? (
            <p className={empty}>{owner ? "Add the services you sell, then set your price for each." : "No services yet."}</p>
          ) : (
            <ul className={list} aria-label="Your services">
              {byCategory(services).map((s) => (
                <li key={s.id} className="border-t border-pw-line">
                  <DetailsRow
                    name={s.name}
                    beside
                    remove={owner ? { action: removeService, field: "service", id: s.id } : undefined}
                    row={
                      <>
                        <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-0.5 text-sm font-semibold text-pw-ink">
                          {s.name}
                          <CategoryTag of={s.lever} />
                        </span>
                        <span
                          className={cn(
                            "shrink-0 text-sm tabular-nums",
                            s.price === null && s.monthly === null ? "font-semibold text-pw-warn" : "text-pw-ink2",
                          )}
                        >
                          {priceLabel(s)}
                        </span>
                      </>
                    }
                  >
                    <p className="m-0 text-sm text-pw-ink2">{s.does}</p>
                    {owner && (
                      <div className="grid grid-cols-6 gap-2 *:col-span-3 [&>:nth-child(3)]:col-span-4 [&>:nth-child(4)]:col-span-2">
                        <ServiceField id={s.id} name={s.name} term="price" value={s.price} />
                        <ServiceField id={s.id} name={s.name} term="monthly" value={s.monthly} />
                        <ServiceField id={s.id} name={s.name} term="runningNote" value={s.runningNote} placeholder="Texting, billed to you" />
                        <ServiceField id={s.id} name={s.name} term="runningLimit" value={s.runningLimit} />
                      </div>
                    )}
                    {owner && <TrialForm id={s.id} name={s.name} trial={s.trial} />}
                  </DetailsRow>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel aria-labelledby="industries-title">
          <PanelHead
            id="industries-title"
            title="Industries You Sell To"
            className="items-center"
            aside={
              owner && (
                <AddDialog
                  label="Add Industry"
                  title="Add Industries"
                  description="Each report starts from the industry's usual numbers."
                  items={all.playbooks}
                  action={addPlaybook}
                  primary={playbooks.length === 0 && services.length > 0}
                />
              )
            }
          />
          {playbooks.length === 0 ? (
            <p className={empty}>{owner ? "Add the industries your prospects work in." : "No industries yet."}</p>
          ) : (
            <ul className={cn(list, "grid-cols-2 gap-x-4")} aria-label="Your industries">
              {byName(playbooks).map((p) => (
                <li key={p.id} className="border-t border-pw-line last:odd:col-span-2">
                  <DetailsRow
                    name={p.name}
                    remove={owner ? { action: removePlaybook, field: "playbook", id: p.id } : undefined}
                    row={<span className="min-w-0 flex-1 text-sm leading-tight font-semibold text-pw-ink">{p.name}</span>}
                  >
                    <dl className="m-0 grid grid-cols-3 gap-x-3">
                      {usualNumbers(p.numbers).map((n) => (
                        <div key={n.label}>
                          <dt className={cn("text-xs whitespace-nowrap", CATEGORY_COLORS[n.category].text)}>{n.label}</dt>
                          <dd className="m-0 text-sm font-semibold text-pw-ink tabular-nums">{n.value}</dd>
                        </div>
                      ))}
                    </dl>
                    {p.variants.length > 0 && <p className="m-0 text-sm text-pw-ink2">{kindsLine(p.variants)}</p>}
                  </DetailsRow>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  );
}
