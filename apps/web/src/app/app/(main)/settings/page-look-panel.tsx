"use client";

import { type AuditFee as AuditFeeAmount, DEFAULT_LOOK, type KeepAnswers, type PageLook, type PastWork as Work, toHex } from "@prepwon/domain";
import { Globe, ImageUp } from "lucide-react";
import { useId, useRef, useState, useTransition } from "react";
import { Panel, PanelHead, primaryAction, secondaryAction } from "@/components/app/parts";
import { AgencyBar } from "@/components/plan/agency";
import { CapacityPicture } from "@/components/plan/capacity";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { drawLogo, readFile } from "@/lib/draw-logo";
import { lookStyle } from "@/lib/page-look";
import { cn } from "@/lib/utils";
import { AuditFee } from "./audit-fee";
import { ClientKeeps } from "./client-keeps";
import { PastWork } from "./past-work";
import { readLookAction, saveLookAction } from "./look-actions";

const field = "min-h-11 rounded-pw-8 border-pw-ink3 bg-pw-surface px-3.5 text-base text-pw-ink placeholder:text-pw-ink3 focus-visible:border-pw-accent focus-visible:ring-pw-accent/30 md:text-base";

/** The logo, two colours and contact on the page a prospect gets, with that page's top beside them as they change. Owners save. */
export function PageLookPanel({ company, website, owner, saved, fee, keeps, work, me }: {
  company: string;
  website: string | null;
  owner: boolean;
  saved: PageLook | null;
  /** What the audit costs; null when it could not be loaded. */
  fee: { fee: AuditFeeAmount | null } | null;
  /** What clients keep; null when it could not be loaded. */
  keeps: KeepAnswers | null;
  /** The company's own finished work; null when it could not be loaded. */
  work: Work[] | null;
  me: { name: string | null; email: string };
}) {
  const id = useId();
  const file = useRef<HTMLInputElement>(null);
  const [look, setLook] = useState<PageLook>(saved ?? { ...DEFAULT_LOOK, ...(owner && { contactName: me.name, contactEmail: me.email }) });
  const [typed, setTyped] = useState({ brand: look.brand, hot: look.hot });
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [saving, startSave] = useTransition();
  const [reading, startRead] = useTransition();

  const change = (part: Partial<PageLook>) => {
    setNote(null);
    setLook((l) => ({ ...l, ...part }));
  };
  const color = (key: "brand" | "hot", value: string) => {
    setTyped((t) => ({ ...t, [key]: value }));
    const c = toHex(value);
    if (c) change({ [key]: c });
  };

  const read = () =>
    startRead(async () => {
      const found = await readLookAction().catch(() => null);
      if (!found?.ok) return setNote({ ok: false, text: found?.error ?? "Your website could not be read. Try again in a moment." });
      const { brand, hot } = found.value;
      const logo = found.value.logo ? await drawLogo(found.value.logo).catch(() => null) : null;
      if (!logo && !brand && !hot) return setNote({ ok: false, text: "Your website shows no logo or colors to use. Add them below." });
      change({ ...(logo && { logo }), ...(brand && { brand }), ...(hot && { hot }) });
      setTyped((t) => ({ brand: brand ?? t.brand, hot: hot ?? t.hot }));
      const got = [logo && "logo", (brand || hot) && "colors"].filter(Boolean).join(" and ");
      setNote({ ok: true, text: `This is the ${got} from your website. Save to use it.` });
    });

  const upload = async (picked: File | undefined) => {
    if (!picked) return;
    try {
      change({ logo: await drawLogo(await readFile(picked)) });
    } catch {
      setNote({ ok: false, text: "That file could not be opened as a picture. Use a PNG, JPG or SVG." });
    }
  };

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (!toHex(typed.brand) || !toHex(typed.hot)) return setNote({ ok: false, text: "Write each color like #0b5563." });
    startSave(async () => {
      const done = await saveLookAction({ ...look, contactName: look.contactName?.trim() || null, contactEmail: look.contactEmail?.trim() || null }).catch(() => null);
      setNote(done?.ok ? { ok: true, text: "Saved. Every page you have sent shows it too." } : { ok: false, text: done?.error ?? "That was not saved. Try again in a moment." });
    });
  };

  const colors = [
    { key: "brand", label: "Main Color" },
    { key: "hot", label: "Highlight Color" },
  ] as const;

  return (
    <Panel>
      <PanelHead title="Prospect Page" aside={owner ? (
        <span className="flex flex-wrap gap-x-6 gap-y-2">
          {keeps && <ClientKeeps saved={keeps} />}
          {work && <PastWork saved={work} />}
          {fee && <AuditFee saved={fee.fee} />}
        </span>
      ) : "Only Owners Change This"} />
      <div data-ends-together className="grid grid-cols-1 gap-6 px-4 pb-5 sm:px-5 xl:grid-cols-[20rem_minmax(0,1fr)] xl:gap-8">
        <form onSubmit={save} noValidate aria-label="Prospect Page Look" className="flex min-w-0 flex-col">
          <fieldset disabled={!owner || saving} className="m-0 flex min-w-0 flex-1 flex-col justify-between gap-5 border-0 p-0">
            <div data-even className="grid auto-rows-fr gap-2 sm:grid-cols-2 sm:gap-x-4 sm:max-xl:has-[>button:nth-of-type(3)]:grid-cols-3 xl:grid-cols-1">
              {owner && website && (
                <button type="button" onClick={read} disabled={reading} className={cn(secondaryAction, "px-2")}>
                  <Globe aria-hidden="true" className="size-4" />
                  {reading ? "Reading Your Website…" : "Use My Website's Logo And Colors"}
                </button>
              )}
              <button type="button" onClick={() => file.current?.click()} className={secondaryAction}>
                <ImageUp aria-hidden="true" className="size-4" />
                {look.logo ? "Change Logo" : "Add A Logo"}
              </button>
              {look.logo && (
                <button type="button" onClick={() => change({ logo: null })} className={secondaryAction}>
                  Remove Logo
                </button>
              )}
              <input
                ref={file}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/svg+xml"
                aria-label="Logo File"
                className="sr-only"
                tabIndex={-1}
                onChange={(e) => {
                  void upload(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
            </div>
            {/* Beside the preview each field is a row of the form, so the space between rows is even. */}
            <div className="grid gap-4 sm:grid-cols-2 xl:contents">
              {colors.map(({ key, label }) => (
                <div key={key} className="grid min-w-0 gap-1.5">
                  <Label htmlFor={`${id}-${key}`} className="text-sm font-bold text-pw-ink">
                    {label}
                  </Label>
                  <div className="flex gap-2">
                    <input
                      type="color"
                      aria-label={`Pick The ${label}`}
                      value={look[key]}
                      onChange={(e) => color(key, e.target.value)}
                      className="h-11 w-12 flex-none cursor-pointer rounded-pw-8 border border-pw-ink3 bg-pw-surface p-1 disabled:cursor-not-allowed"
                    />
                    <Input id={`${id}-${key}`} value={typed[key]} onChange={(e) => color(key, e.target.value)} spellCheck={false} className={field} />
                  </div>
                </div>
              ))}
              <div className="grid min-w-0 gap-1.5">
                <Label htmlFor={`${id}-name`} className="text-sm font-bold text-pw-ink">
                  Contact Name
                </Label>
                <Input id={`${id}-name`} value={look.contactName ?? ""} maxLength={80} onChange={(e) => change({ contactName: e.target.value })} className={field} />
              </div>
              <div className="grid min-w-0 gap-1.5">
                <Label htmlFor={`${id}-email`} className="text-sm font-bold text-pw-ink">
                  Contact Email
                </Label>
                <Input id={`${id}-email`} type="email" value={look.contactEmail ?? ""} onChange={(e) => change({ contactEmail: e.target.value })} className={field} />
              </div>
            </div>
            {owner && (
              <button type="submit" className={cn(primaryAction, "sm:w-[calc(50%-0.5rem)] xl:w-full")}>
                {saving ? "Saving…" : "Save"}
              </button>
            )}
          </fieldset>
          <p role="status" className={cn("mt-3 mb-0 text-sm font-semibold empty:hidden", note?.ok ? "text-pw-ink" : "text-pw-warn")}>
            {note?.text}
          </p>
        </form>
        <Preview company={company} look={look} />
      </div>
    </Panel>
  );
}

/** A week for the picture: six openings of twenty, two of them filled. */
const WEEK = { room: 20, empty: 6, worth: null, unit: { one: "visit", many: "visits", per: "week" } } as const;
const PRICES = [
  { name: "Reminder Texts", price: "$900" },
  { name: "Win-Back Messages", price: "$600" },
];

/** The page a prospect gets, in small and in the chosen look: who it is from, their room, what gets built and the price. */
function Preview({ company, look }: { company: string; look: PageLook }) {
  return (
    <figure aria-label="Preview" className="plan-page @container m-0 flex min-w-0 flex-col overflow-hidden rounded-pw-14 border border-pw-line" data-preview style={lookStyle(look)}>
      <div className="flex flex-col gap-8 bg-brand p-5 text-primary-foreground @lg:p-8">
        <AgencyBar name={company} look={{ ...look, contactName: look.contactName?.trim() || null, contactEmail: look.contactEmail?.trim() || null }} />
        <div className="grid items-center gap-6 @lg:grid-cols-2">
          <div>
            <p className="m-0 text-3xl leading-tight font-extrabold tracking-tight text-balance">Fill The Room You Already Have</p>
            <p className="mt-2 mb-0 text-brand-soft">What we talked about, and the plan.</p>
          </div>
          <CapacityPicture capacity={WEEK} filled={2} />
        </div>
      </div>
      <div className="grid flex-1 items-center gap-6 bg-tint p-5 text-foreground @lg:grid-cols-2 @lg:p-8">
        <div>
          <p className="m-0 text-xl font-bold tracking-tight">What We Will Build</p>
          <ul className="m-0 mt-2 list-none divide-y divide-border p-0">
            {PRICES.map((p) => (
              <li key={p.name} className="flex justify-between gap-3 py-2 text-sm">
                <span className="font-semibold">{p.name}</span>
                <span className="tabular-nums">{p.price}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="flex flex-col gap-3 rounded-2xl bg-white p-4 shadow-sm">
          <span className="flex items-baseline justify-between gap-3">
            <span className="font-bold">Total</span>
            <span className="text-3xl leading-none font-extrabold tracking-tight text-brand-text">$1,500</span>
          </span>
          <span className="rounded-[8px] bg-hot px-4 py-2 text-center font-bold text-hot-ink">Accept The Plan</span>
        </div>
      </div>
    </figure>
  );
}
