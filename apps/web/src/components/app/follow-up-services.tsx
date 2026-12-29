import { type PricedService, amountsText, lineText, monthlyOf, totalOf, trialText } from "@prepwon/domain";
import { rowList } from "@/components/app/fact-rows";
import { Switch } from "@/components/ui/switch";

/** The services on a page, or in one of its two ways to start, and which of them are sold as their trial. */
type Picked = { serviceIds: string[]; trialIds: string[] };

/** The picked services, each without its trial when it is sold in full. */
export const pickedFrom = (services: PricedService[], { serviceIds, trialIds }: Picked) =>
  services.filter((s) => serviceIds.includes(s.id)).map((s) => (trialIds.includes(s.id) ? s : { ...s, trial: null }));

/** Services with their prices. Past `max` it says how many more there are, so a long list does not make its card taller than the ones beside it. */
export function PriceList({ services, max = Infinity }: { services: PricedService[]; max?: number }) {
  if (services.length === 0) return <p className="m-0 mt-1 text-sm text-pw-ink2">None chosen.</p>;
  // One more takes the line that says so.
  const shown = services.length > max + 1 ? services.slice(0, max) : services;
  return (
    <>
      <ul className={rowList}>
        {shown.map((s) => (
          <li key={s.id} className="flex items-center justify-between gap-6">
            <span className="min-w-0 text-pw-ink">{s.name}</span>
            <span className="flex-none text-right text-pw-ink2 tabular-nums">{lineText(s, "No Price Set")}</span>
          </li>
        ))}
      </ul>
      {shown.length < services.length && <p className="m-0 mt-1 text-sm text-pw-ink2">And {services.length - shown.length} more</p>}
    </>
  );
}

/** A page's two ways to start, a row each: what it adds up to, and what is in it. */
export function WaysToStart({ ways }: { ways: { name: string; services: PricedService[] }[] }) {
  return (
    <ul className={rowList}>
      {ways.map(({ name, services }, i) => (
        <li key={i} className="flex flex-col justify-center">
          <span className="flex justify-between gap-6">
            <span className="min-w-0 font-semibold text-pw-ink">{name}</span>
            <span className="flex-none text-pw-ink2 tabular-nums">{amountsText({ price: totalOf(services), monthly: monthlyOf(services) }, "No Price Set")}</span>
          </span>
          <span className="line-clamp-2 text-pw-ink2">{services.map((s) => s.name).join(", ") || "None chosen."}</span>
        </li>
      ))}
    </ul>
  );
}

/** The list with `id` in it or not, the rest in place. */
const withId = (ids: string[], id: string, on: boolean) => [...ids.filter((x) => x !== id), ...(on ? [id] : [])];

/** The company's services with their prices, each to put on the page or leave off. */
export function ServicePicker({ legend, services, value: { serviceIds, trialIds }, onChange }: { legend: string; services: PricedService[]; value: Picked; onChange: (picked: Picked) => void }) {
  return (
    <fieldset className="m-0 flex flex-col gap-1 border-0 p-0">
      <legend className="mb-1.5 p-0 text-sm font-bold text-pw-ink">{legend}</legend>
      {services.length === 0 && <p className="m-0 text-sm text-pw-ink2">Add your services and prices on the Playbooks screen to list them here.</p>}
      {services.map((s) => (
        <div key={s.id} className="border-t border-pw-line first-of-type:border-t-0">
          <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3 py-1">
            <span className="flex min-w-0 items-center gap-3">
              <input
                type="checkbox"
                checked={serviceIds.includes(s.id)}
                // Its trial comes with it; the switch below takes it off again.
                onChange={(e) => onChange({ serviceIds: withId(serviceIds, s.id, e.target.checked), trialIds: withId(trialIds, s.id, e.target.checked && !!s.trial) })}
                className="size-4 flex-none accent-[var(--pw-accent)]"
              />
              <span className="truncate text-sm text-pw-ink">{s.name}</span>
            </span>
            <span className="flex-none text-sm text-pw-ink2 tabular-nums">{amountsText(s, "No Price Set")}</span>
          </label>
          {s.trial && serviceIds.includes(s.id) && (
            <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3 pb-1 pl-7 text-sm text-pw-ink">
              <span>Offer The Trial, {trialText(s.trial)}</span>
              <Switch
                checked={trialIds.includes(s.id)}
                onCheckedChange={(on) => onChange({ serviceIds, trialIds: withId(trialIds, s.id, on) })}
                aria-label={`Offer the trial of ${s.name}`}
                className="flex-none"
              />
            </label>
          )}
        </div>
      ))}
    </fieldset>
  );
}

/** What the page calls one of its two ways to start. */
export function OptionName({ id, label, value, onChange }: { id: string; label: string; value: string; onChange: (name: string) => void }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-bold text-pw-ink">
        {label}
      </label>
      <input
        id={id}
        value={value}
        maxLength={40}
        onChange={(e) => onChange(e.target.value)}
        className="min-h-11 w-full rounded-pw-8 border border-pw-ink3 bg-pw-surface px-3.5 py-2.5 text-base text-pw-ink outline-none focus-visible:border-pw-accent"
      />
    </div>
  );
}
