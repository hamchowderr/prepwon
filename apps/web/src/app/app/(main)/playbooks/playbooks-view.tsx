"use client";

import { useMemo, useState } from "react";
import { Chip, PageTitle, Panel, PanelHead, primaryAction, SampleNote, secondaryAction } from "@/components/app/parts";
import { LIBRARY, LIBRARY_CATEGORIES, SERVICES } from "@/lib/sample";
import { cn } from "@/lib/utils";

const priceInput =
  "min-h-10 w-24 rounded-[8px] border border-pw-ink3 bg-pw-surface px-2 text-sm text-pw-ink placeholder:text-pw-ink3";

/** Your services and prices, and the playbook library to add from (Playbooks.html, DirLibrary.html). */
export function PlaybooksView() {
  const [category, setCategory] = useState("Matches your site");
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState(LIBRARY[1]!.id);
  const [added, setAdded] = useState<string[]>([LIBRARY[0]!.id]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return LIBRARY.filter(
      (p) =>
        (category === "All" || (category === "Matches your site" ? p.matches : p.category === category)) &&
        (!q || `${p.name} ${p.does}`.toLowerCase().includes(q)),
    );
  }, [category, query]);
  const selected = LIBRARY.find((p) => p.id === selectedId)!;
  const counts = (c: string) =>
    c === "All" ? LIBRARY.length : c === "Matches your site" ? LIBRARY.filter((p) => p.matches).length : LIBRARY.filter((p) => p.category === c).length;

  return (
    <div className="flex flex-col gap-5 px-5 py-6 sm:px-8">
      <PageTitle
        title="Playbooks"
        lede="What you sell, what it costs, and what to ask. Every report and the live co-pilot read from here."
      />
      <SampleNote>Sample services and prices. Your own come from your website at setup, and you set every price.</SampleNote>

      <Panel>
        <PanelHead title={`Your services · ${SERVICES.length}`} aside="Changes save as you type" />
        <div className="overflow-x-auto">
          <table className="w-full min-w-[46rem] border-collapse text-sm">
            <thead>
              <tr className="bg-pw-panel text-left text-xs font-bold text-pw-ink3">
                <th className="px-5 py-2.5">Service</th>
                <th className="px-3 py-2.5">Setup</th>
                <th className="px-3 py-2.5">Monthly</th>
                <th className="px-3 py-2.5">Lever it fixes</th>
                <th className="px-3 py-2.5">Recommend when the website shows</th>
              </tr>
            </thead>
            <tbody>
              {SERVICES.map((s) => (
                <tr key={s.name} className="border-t border-pw-line">
                  <th scope="row" className="px-5 py-3 text-left">
                    <span className="block font-bold text-pw-ink">{s.name}</span>
                    <span className="text-xs font-normal text-pw-ink3">{s.does}</span>
                  </th>
                  <td className="px-3 py-3">
                    <input aria-label={`${s.name} setup price`} defaultValue={s.setup} className={priceInput} />
                  </td>
                  <td className="px-3 py-3">
                    <input aria-label={`${s.name} monthly price`} defaultValue={s.monthly} placeholder="None" className={priceInput} />
                  </td>
                  <td className="px-3 py-3">
                    <Chip tone="accent">{s.lever}</Chip>
                  </td>
                  <td className="px-3 py-3 text-pw-ink2">{s.when}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <section aria-labelledby="library-title" className="flex flex-col gap-3">
        <div>
          <h2 id="library-title" className="m-0 font-serif text-[1.75rem] font-medium text-pw-ink">
            Library. <span className="text-pw-ink3">Add one, set your price.</span>
          </h2>
          <p className="m-0 text-sm text-pw-ink2">
            Each playbook tells the report what to look for and the call what to ask. Prices start empty: you set your own.
          </p>
        </div>
        <div className="grid gap-4 lg:grid-cols-[13rem_minmax(0,1fr)] 2xl:grid-cols-[13rem_minmax(0,1fr)_22rem]">
          <nav aria-label="Library categories" className="flex flex-col gap-0.5">
            {["All", "Matches your site", ...LIBRARY_CATEGORIES].map((c) => (
              <button
                key={c}
                type="button"
                aria-pressed={category === c}
                onClick={() => setCategory(c)}
                className={cn(
                  "flex min-h-9 cursor-pointer items-center justify-between rounded-[8px] border-0 bg-transparent px-3 text-left text-sm text-pw-ink2 hover:bg-pw-hl",
                  category === c && "bg-pw-hl font-bold text-pw-ink",
                )}
              >
                {c}
                <span className="text-xs text-pw-ink3">{counts(c)}</span>
              </button>
            ))}
          </nav>
          <div className="flex min-w-0 flex-col gap-2">
            <label htmlFor="pb-search" className="sr-only">
              Search playbooks
            </label>
            <input
              id="pb-search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={`Search ${LIBRARY.length} playbooks`}
              className="min-h-10 rounded-[8px] border border-pw-ink3 bg-pw-surface px-3 text-sm text-pw-ink placeholder:text-pw-ink3"
            />
            <ul className="m-0 flex list-none flex-col gap-2 p-0">
              {shown.map((p) => (
                <li key={p.id}>
                  <div
                    className={cn(
                      "flex items-center gap-3 rounded-[12px] border border-pw-line bg-pw-surface p-3 pl-4",
                      p.id === selectedId && "border-l-4 border-l-pw-accent",
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedId(p.id)}
                      className="flex min-w-0 flex-1 cursor-pointer flex-col items-start gap-1 border-0 bg-transparent p-0 text-left"
                    >
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-pw-ink">{p.name}</span>
                        {p.matches && <Chip tone="accent">Matches your site</Chip>}
                      </span>
                      <span className="text-sm text-pw-ink2">{p.does}</span>
                      <span className="font-mono text-xs text-pw-ink3">Fixes: {p.fixes}</span>
                    </button>
                    {added.includes(p.id) ? (
                      <Chip tone="good">Added</Chip>
                    ) : (
                      <button type="button" className={secondaryAction} onClick={() => setAdded((a) => [...a, p.id])}>
                        Add
                      </button>
                    )}
                  </div>
                </li>
              ))}
              {shown.length === 0 && <li className="p-4 text-sm text-pw-ink3">No playbook matches. Try another word.</li>}
            </ul>
          </div>
          <Panel className="flex flex-col gap-4 self-start p-5 lg:col-span-2 2xl:col-span-1">
            <p className="m-0 font-mono text-xs text-pw-ink3">Playbook · ready-made</p>
            <h3 className="m-0 font-serif text-[1.75rem] leading-tight font-medium text-pw-ink">{selected.name}</h3>
            <p className="m-0 text-sm text-pw-ink2">
              Comes with what the report looks for, the questions to ask, and how the value is worked out.{" "}
              <span className="text-pw-ink">You only set the price.</span>
            </p>
            <div className="grid grid-cols-2 gap-2 text-sm">
              <label className="flex flex-col gap-1 text-pw-ink2">
                Your setup price
                <input placeholder="$" className={cn(priceInput, "w-full")} />
              </label>
              <label className="flex flex-col gap-1 text-pw-ink2">
                Your monthly price
                <input placeholder="$" className={cn(priceInput, "w-full")} />
              </label>
            </div>
            <div className="rounded-[10px] border border-pw-line bg-pw-panel p-3">
              <p className="m-0 text-sm font-bold text-pw-ink">What&apos;s inside</p>
              <ul className="m-0 mt-1.5 flex flex-col gap-1 pl-5 text-sm text-pw-ink2">
                {selected.inside.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </div>
            <button
              type="button"
              className={primaryAction}
              disabled={added.includes(selected.id)}
              onClick={() => setAdded((a) => [...a, selected.id])}
            >
              {added.includes(selected.id) ? "In your playbooks" : "Add to my playbooks"}
            </button>
          </Panel>
        </div>
      </section>
    </div>
  );
}
