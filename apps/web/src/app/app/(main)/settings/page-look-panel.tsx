"use client";

import { DEFAULT_LOOK, type PageLook, toHex } from "@prepwon/domain";
import { Globe, ImageUp } from "lucide-react";
import { useId, useRef, useState, useTransition } from "react";
import { Panel, PanelHead, primaryAction, secondaryAction } from "@/components/app/parts";
import { AgencyBar } from "@/components/plan/agency";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { drawLogo, readFile } from "@/lib/draw-logo";
import { lookStyle } from "@/lib/page-look";
import { cn } from "@/lib/utils";
import { readLookAction, saveLookAction } from "./look-actions";

const field = "min-h-11 rounded-pw-8 border-pw-ink3 bg-pw-surface px-3.5 text-base text-pw-ink placeholder:text-pw-ink3 focus-visible:border-pw-accent focus-visible:ring-pw-accent/30 md:text-base";

/** The logo, two colours and contact on the page a prospect gets, with that page's top beside them as they change. Owners save. */
export function PageLookPanel({ company, website, owner, saved, me }: {
  company: string;
  website: string | null;
  owner: boolean;
  saved: PageLook | null;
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
      <PanelHead title="Prospect Page" aside={owner ? undefined : "Only Owners Change This"} />
      <div className="grid gap-6 px-5 pb-5 md:grid-cols-2">
        <form onSubmit={save} noValidate aria-label="Prospect Page Look" className="min-w-0">
          <fieldset disabled={!owner || saving} className="m-0 flex min-w-0 flex-col gap-4 border-0 p-0">
            {owner && website && (
              <button type="button" onClick={read} disabled={reading} className={cn(secondaryAction, "self-start")}>
                <Globe aria-hidden="true" className="size-4" />
                {reading ? "Reading Your Website…" : "Use My Website's Logo And Colors"}
              </button>
            )}
            <div className="flex flex-wrap items-center gap-2">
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
            <div className="grid gap-4 sm:grid-cols-2">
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
              <button type="submit" className={cn(primaryAction, "self-start")}>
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

/** The top of the page a prospect gets, in the chosen look. */
function Preview({ company, look }: { company: string; look: PageLook }) {
  return (
    <figure aria-label="Preview" className="plan-page m-0 self-start overflow-hidden rounded-pw-14 border border-pw-line" data-preview style={lookStyle(look)}>
      <div className="bg-brand p-5 text-primary-foreground">
        <AgencyBar name={company} look={{ ...look, contactName: look.contactName?.trim() || null, contactEmail: look.contactEmail?.trim() || null }} />
        <p className="mt-6 mb-0 text-3xl leading-tight font-extrabold tracking-tight text-balance">Fill The Room You Already Have</p>
        <p className="mt-2 mb-0 text-brand-soft">What we talked about, and the plan.</p>
        <p className="mt-4 mb-0 flex items-baseline gap-3">
          <strong className="text-5xl leading-none font-extrabold text-hot">30%</strong> of your week is open
        </p>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 bg-tint p-5">
        <span className="font-bold text-brand-text">What Changes First</span>
        <span className="rounded-[8px] bg-hot px-4 py-2 font-bold text-hot-ink">Accept The Plan</span>
      </div>
    </figure>
  );
}
