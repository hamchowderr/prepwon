import type { OrgPlaybook, OrgService } from "@prepwon/db";
import { Plus, X } from "lucide-react";
import { Chip, PageTitle, Panel, PanelHead, secondaryAction } from "@/components/app/parts";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { LEVER_NAMES } from "@/lib/levers";
import { kindsLine, libraryLeft, numbersLine, priceLabel } from "@/lib/playbooks";
import { addPlaybook, addService, removePlaybook, removeService } from "./actions";
import { PriceField } from "./price-field";

const row = "flex items-center justify-between gap-3 border-t border-pw-line py-3 first:border-t-0";
const iconButton =
  "inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-pw-6 border-0 bg-transparent text-pw-ink3 hover:bg-pw-hl hover:text-pw-ink";

function Remove({ action, field, id, name }: { action: (f: FormData) => Promise<void>; field: string; id: string; name: string }) {
  return (
    <form action={action}>
      <input type="hidden" name={field} value={id} />
      <button type="submit" className={iconButton} aria-label={`Remove ${name}`}>
        <X className="size-4" aria-hidden="true" />
      </button>
    </form>
  );
}

function Add({ action, id, name }: { action: (f: FormData) => Promise<void>; id: string; name: string }) {
  return (
    <form action={action} className="shrink-0">
      <input type="hidden" name="template" value={id} />
      <button type="submit" className={secondaryAction} aria-label={`Add ${name}`}>
        <Plus className="size-4" aria-hidden="true" /> Add
      </button>
    </form>
  );
}

/** What the company sells and at what price, the industries it sells to, and the shared library to add from. */
export function PlaybooksView({ services, playbooks, owner }: { services: OrgService[]; playbooks: OrgPlaybook[]; owner: boolean }) {
  const left = libraryLeft(services, playbooks);
  return (
    <div className="flex flex-col gap-5 px-5 py-6 sm:px-8">
      <PageTitle
        title="Playbooks"
        lede="What you sell, what it costs, and the usual numbers for the industries you sell to. Every report reads from here."
      />
      {!owner && <p className="m-0 text-sm text-pw-ink2">Only owners change services, prices and industries.</p>}

      <div className="grid gap-5 xl:grid-cols-2">
        <Panel className="min-w-0 self-start" aria-labelledby="services-title">
          <PanelHead id="services-title" title="Your Services" aside={`${services.length}`} />
          {services.length === 0 ? (
            <p className="m-0 px-5 pb-4 text-sm text-pw-ink2">No services yet. Add the ones you sell from the library below.</p>
          ) : (
            <ul className="m-0 list-none px-5 pb-1" aria-label="Your services">
              {services.map((s) => (
                <li key={s.id} className={`${row} flex-wrap`}>
                  <span className="min-w-0 flex-1 basis-48 leading-tight">
                    <span className="block truncate font-semibold text-pw-ink">{s.name}</span>
                    <span className="block truncate text-xs text-pw-ink3">
                      {LEVER_NAMES[s.lever]} · {s.does}
                    </span>
                  </span>
                  <span className="ml-auto flex shrink-0 items-center gap-1">
                    {owner ? (
                      <>
                        <PriceField id={s.id} name={s.name} kind="price" amount={s.price} />
                        <PriceField id={s.id} name={s.name} kind="monthly" amount={s.monthly} />
                        <Remove action={removeService} field="service" id={s.id} name={s.name} />
                      </>
                    ) : (
                      <Chip tone={s.price === null && s.monthly === null ? "warn" : "plain"}>{priceLabel(s)}</Chip>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel className="min-w-0 self-start" aria-labelledby="industries-title">
          <PanelHead id="industries-title" title="Your Industries" aside={`${playbooks.length}`} />
          {playbooks.length === 0 ? (
            <p className="m-0 px-5 pb-4 text-sm text-pw-ink2">
              No industries yet. Add the ones your prospects work in, so each report starts from their usual numbers.
            </p>
          ) : (
            <ul className="m-0 list-none px-5 pb-1" aria-label="Your industries">
              {playbooks.map((p) => (
                <li key={p.id} className={row}>
                  <span className="min-w-0 leading-tight">
                    <span className="block truncate font-semibold text-pw-ink">{p.name}</span>
                    <span className="block truncate text-xs text-pw-ink3">{numbersLine(p.numbers)}</span>
                    {p.variants.length > 0 && <span className="block text-xs text-pw-ink3">{kindsLine(p.variants)}</span>}
                  </span>
                  {owner && <Remove action={removePlaybook} field="playbook" id={p.id} name={p.name} />}
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      {owner && (
        <Panel aria-labelledby="library-title">
          <PanelHead id="library-title" title="Add From The Library" />
          <Tabs defaultValue="services" className="px-5 pb-4">
            <TabsList>
              <TabsTrigger value="services">Services · {left.services.length}</TabsTrigger>
              <TabsTrigger value="industries">Industries · {left.playbooks.length}</TabsTrigger>
            </TabsList>
            <TabsContent value="services">
              {left.services.length === 0 ? (
                <p className="m-0 py-3 text-sm text-pw-ink2">Every service in the library is in yours.</p>
              ) : (
                <ul className="m-0 max-h-[22rem] list-none overflow-y-auto p-0 pr-1" aria-label="Services to add">
                  {left.services.map((t) => (
                    <li key={t.id} className="flex items-center justify-between gap-3 border-t border-pw-line py-3">
                      <span className="min-w-0 leading-tight">
                        <span className="block font-semibold text-pw-ink">{t.name}</span>
                        <span className="block text-xs text-pw-ink3">
                          {LEVER_NAMES[t.lever]} · {t.does}
                        </span>
                      </span>
                      <Add action={addService} id={t.id} name={t.name} />
                    </li>
                  ))}
                </ul>
              )}
            </TabsContent>
            <TabsContent value="industries">
              {left.playbooks.length === 0 ? (
                <p className="m-0 py-3 text-sm text-pw-ink2">Every industry in the library is in yours.</p>
              ) : (
                <ul className="m-0 max-h-[22rem] list-none overflow-y-auto p-0 pr-1" aria-label="Industries to add">
                  {left.playbooks.map((t) => (
                    <li key={t.id} className="flex items-center justify-between gap-3 border-t border-pw-line py-3">
                      <span className="min-w-0 leading-tight">
                        <span className="block font-semibold text-pw-ink">{t.name}</span>
                        <span className="block text-xs text-pw-ink3">{numbersLine(t.values)}</span>
                        {t.variants && <span className="block text-xs text-pw-ink3">{kindsLine(t.variants)}</span>}
                      </span>
                      <Add action={addPlaybook} id={t.id} name={t.name} />
                    </li>
                  ))}
                </ul>
              )}
            </TabsContent>
          </Tabs>
        </Panel>
      )}
    </div>
  );
}
