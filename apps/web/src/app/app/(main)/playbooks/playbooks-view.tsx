import type { OrgPlaybook, OrgService } from "@prepwon/db";
import { Plus, X } from "lucide-react";
import { CategoryTag } from "@/components/app/category-tag";
import { Chip, PageTitle, Panel, PanelHead, pageFrame, secondaryAction } from "@/components/app/parts";
import { CATEGORY_COLORS } from "@/lib/levers";
import { byCategory, fillLastRow, kindsLine, libraryLeft, priceLabel, usualNumbers } from "@/lib/playbooks";
import { cn } from "@/lib/utils";
import { addPlaybook, addService, removePlaybook, removeService } from "./actions";
import { PriceField } from "./price-field";

const pairs = "m-0 grid list-none gap-x-8 px-4 pb-2 sm:px-5 lg:grid-cols-2";
/** One row of a two-across list; an odd last row takes the full width. */
const row = "flex items-center justify-between gap-3 border-t border-pw-line py-2.5 lg:last:odd:col-span-2";
const iconButton =
  "inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-pw-6 border-0 bg-transparent text-pw-ink3 hover:bg-pw-hl hover:text-pw-ink";
const addHeading = "m-0 border-t border-pw-line px-4 pt-3.5 pb-2.5 text-sm font-bold text-pw-ink2 sm:px-5";
const empty = "m-0 px-4 pb-4 text-sm text-pw-ink2 sm:px-5";

type Action = (form: FormData) => Promise<void>;

function Remove({ action, field, id, name }: { action: Action; field: string; id: string; name: string }) {
  return (
    <form action={action} className="shrink-0">
      <input type="hidden" name={field} value={id} />
      <button type="submit" className={iconButton} aria-label={`Remove ${name}`}>
        <X className="size-4" aria-hidden="true" />
      </button>
    </form>
  );
}

function ServiceText({ service }: { service: Pick<OrgService, "name" | "lever" | "does"> }) {
  return (
    <div className="min-w-0 flex-1 basis-40 leading-snug">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="text-sm font-semibold text-pw-ink">{service.name}</span>
        <CategoryTag of={service.lever} />
      </div>
      <p className="m-0 mt-0.5 text-[0.8125rem] text-pw-ink2">{service.does}</p>
    </div>
  );
}

/** The services and industries the company sells to, each followed by what it can add. */
export function PlaybooksView({ services, playbooks, owner }: { services: OrgService[]; playbooks: OrgPlaybook[]; owner: boolean }) {
  const left = libraryLeft(services, playbooks);
  return (
    <div className={pageFrame}>
      <PageTitle title="Playbooks" lede="Your services and prices, and the industries you sell to. Every report uses them." />
      {!owner && <p className="m-0 text-sm text-pw-ink2">Only owners change services, prices and industries.</p>}

      <Panel aria-labelledby="services-title">
        <PanelHead id="services-title" title="Services You Sell" aside="Colors show what each service improves" />
        {services.length === 0 ? (
          <p className={empty}>{owner ? "Add the services you sell, then set your price for each." : "No services yet."}</p>
        ) : (
          <ul className={pairs} aria-label="Your services">
            {byCategory(services).map((s) => (
              <li key={s.id} className={cn(row, "flex-wrap")}>
                <ServiceText service={s} />
                {owner ? (
                  <div className="ml-auto flex shrink-0 items-center gap-1">
                    <PriceField id={s.id} name={s.name} kind="price" amount={s.price} />
                    <PriceField id={s.id} name={s.name} kind="monthly" amount={s.monthly} />
                    <Remove action={removeService} field="service" id={s.id} name={s.name} />
                  </div>
                ) : (
                  <Chip tone={s.price === null && s.monthly === null ? "warn" : "plain"}>{priceLabel(s)}</Chip>
                )}
              </li>
            ))}
          </ul>
        )}
        {owner && left.services.length > 0 && (
          <>
            <h3 className={addHeading}>Add A Service</h3>
            <ul className={pairs} aria-label="Services to add">
              {byCategory(left.services).map((t) => (
                <li key={t.id} className={row}>
                  <ServiceText service={t} />
                  <form action={addService} className="shrink-0">
                    <input type="hidden" name="template" value={t.id} />
                    <button type="submit" className={cn(secondaryAction, "px-3")} aria-label={`Add ${t.name}`}>
                      <Plus className="size-4" aria-hidden="true" /> Add
                    </button>
                  </form>
                </li>
              ))}
            </ul>
          </>
        )}
      </Panel>

      <Panel aria-labelledby="industries-title">
        <PanelHead id="industries-title" title="Industries You Sell To" />
        {playbooks.length === 0 ? (
          <p className={empty}>
            {owner ? "Add the industries your prospects work in. Each report starts from that industry's usual numbers." : "No industries yet."}
          </p>
        ) : (
          <ul className={pairs} aria-label="Your industries">
            {playbooks.map((p) => (
              <li key={p.id} className={row}>
                <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-6 gap-y-2">
                  <div className="min-w-0 flex-1 basis-44 leading-snug">
                    <p className="m-0 text-sm font-semibold text-pw-ink">{p.name}</p>
                    {p.variants.length > 0 && <p className="m-0 text-xs text-pw-ink3">{kindsLine(p.variants)}</p>}
                  </div>
                  <dl className="m-0 grid shrink-0 grid-cols-3 gap-x-4">
                    {usualNumbers(p.numbers).map((n) => (
                      <div key={n.label}>
                        <dt className={cn("text-xs whitespace-nowrap", CATEGORY_COLORS[n.category].text)}>{n.label}</dt>
                        <dd className="m-0 text-sm font-semibold text-pw-ink tabular-nums">{n.value}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
                {owner && <Remove action={removePlaybook} field="playbook" id={p.id} name={p.name} />}
              </li>
            ))}
          </ul>
        )}
        {owner && left.playbooks.length > 0 && (
          <>
            <h3 className={addHeading}>Add An Industry</h3>
            <ul className="m-0 grid list-none grid-cols-2 gap-2 px-4 pb-4 sm:grid-cols-4 sm:px-5" aria-label="Industries to add">
              {left.playbooks.map((t, i) => (
                <li key={t.id} className={fillLastRow(i, left.playbooks.length)}>
                  <form action={addPlaybook} className="h-full">
                    <input type="hidden" name="template" value={t.id} />
                    <button
                      type="submit"
                      aria-label={`Add ${t.name}`}
                      className="flex h-full min-h-10 w-full cursor-pointer items-center gap-2 rounded-pw-8 border border-pw-line bg-pw-panel px-3 py-2 text-left text-sm leading-tight font-semibold text-pw-ink transition-colors hover:bg-pw-hl"
                    >
                      <Plus className="size-4 shrink-0 text-pw-ink3" aria-hidden="true" /> {t.name}
                    </button>
                  </form>
                </li>
              ))}
            </ul>
          </>
        )}
      </Panel>
    </div>
  );
}
