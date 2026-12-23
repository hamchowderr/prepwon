"use client";

import { BOOKING_FIELD_LABELS, BOOKING_FIELDS, BOOKING_TOOLS, bookingToolName, readerFor } from "@prepwon/domain";
import { CalendarPlus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useActionState, useState } from "react";
import { Chip, Logo, Panel, PanelHead, primaryAction, secondaryAction } from "@/components/app/parts";
import { bookingSetup } from "@/lib/booking-setup";
import { BOOKING_TOOL_LOGOS } from "@/lib/integrations";
import type { HookDelivery, HookView } from "@/lib/server/booking-hook";
import { cn } from "@/lib/utils";
import { type BookingAddressState, type BookingHookState, makeBookingAddress, saveBookingHook } from "./actions";

const field = "min-h-11 w-full min-w-0 rounded-pw-8 border border-pw-ink3 bg-pw-surface px-3 text-base text-pw-ink placeholder:text-pw-ink3 sm:w-80";
const STATUS = {
  booked: { tone: "good", label: "Booked" },
  repeated: { tone: "good", label: "Already Booked" },
  incomplete: { tone: "warn", label: "Missing Fields" },
  moved: { tone: "good", label: "Moved" },
  cancelled: { tone: "plain", label: "Cancelled" },
  ignored: { tone: "plain", label: "Not A Booking" },
} as const;

function short(value: string): string {
  return value.length > 40 ? `${value.slice(0, 39)}…` : value;
}

function ToolLogo({ id }: { id: string }) {
  const logo = BOOKING_TOOL_LOGOS[id];
  if (logo) return <Logo src={logo.logo} alt="" />;
  return (
    <span className="inline-flex h-9 w-9 flex-none items-center justify-center rounded-pw-8 border border-pw-line text-pw-ink2">
      <CalendarPlus size={20} aria-hidden />
    </span>
  );
}

/** A webhook tool is connected once a booking from it was read; until then it waits for one. */
function ToolChip({ connected, waiting }: { connected: boolean; waiting: boolean }) {
  if (connected) return <Chip tone="good">Connected</Chip>;
  return waiting ? <Chip tone="warn">Waiting For A Booking</Chip> : <Chip>Not Connected</Chip>;
}

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <li className="flex gap-3 border-t border-pw-line px-4 py-4 sm:px-5">
      <span aria-hidden className="inline-flex h-6 w-6 flex-none items-center justify-center rounded-full bg-pw-hl text-xs font-bold text-pw-ink">
        {n}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <h3 className="m-0 text-base leading-6 font-bold text-pw-ink">{title}</h3>
        {children}
      </div>
    </li>
  );
}

function Message({ state }: { state: BookingHookState }) {
  if (!state.message) return null;
  return (
    <p role="status" className={cn("m-0 text-sm font-semibold", state.ok ? "text-pw-ink" : "text-pw-warn")}>
      {state.message}
    </p>
  );
}

/** The saved mapping, carried along by a form that does not show it. */
function KeptMapping({ view }: { view: HookView }) {
  return BOOKING_FIELDS.map((f) => view.mapping?.[f] && <input key={f} type="hidden" name={`map_${f}`} value={view.mapping[f]} />);
}

function Address({ tool, saved, owner, ready }: { tool: string; saved: boolean; owner: boolean; ready: boolean }) {
  const [state, action, pending] = useActionState<BookingAddressState, FormData>(makeBookingAddress, { address: null, error: null });
  const [copied, setCopied] = useState(false);
  return (
    <>
      {state.address ? (
        <>
          <div className="flex flex-wrap gap-2">
            <input
              aria-label="Webhook Address"
              readOnly
              value={state.address}
              onFocus={(e) => e.currentTarget.select()}
              className={cn(field, "flex-1 basis-64 font-mono text-sm sm:w-auto")}
            />
            <button
              type="button"
              className={secondaryAction}
              onClick={async () => {
                await navigator.clipboard.writeText(state.address ?? "");
                setCopied(true);
              }}
            >
              {copied ? "Copied" : "Copy"}
            </button>
          </div>
          <p className="m-0 text-sm text-pw-ink2">Copy it now. It holds a key, so it is shown only once.</p>
        </>
      ) : (
        <form action={action} className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <input type="hidden" name="tool" value={tool} />
          <button type="submit" className={saved ? secondaryAction : primaryAction} disabled={!owner || !ready || pending}>
            {saved ? "Make A New Address" : "Make Webhook Address"}
          </button>
          <p className="m-0 min-w-0 flex-1 basis-56 text-sm text-pw-ink2">
            {ready ? "Any address you made before stops working." : "Not set up on this server yet"}
          </p>
        </form>
      )}
      {state.error && (
        <p role="alert" className="m-0 text-sm font-semibold text-pw-warn">
          {state.error}
        </p>
      )}
    </>
  );
}

function SigningSecret({ tool, name, view, owner }: { tool: string; name: string; view: HookView; owner: boolean }) {
  const [state, action, pending] = useActionState<BookingHookState, FormData>(saveBookingHook, { ok: null, message: null });
  const signed = view.tool === tool && view.signed;
  return (
    <form action={action} className="flex flex-col gap-2">
      <input type="hidden" name="tool" value={tool} />
      {view.tool === tool && <KeptMapping view={view} />}
      <label htmlFor="hook-signing" className="text-sm font-semibold text-pw-ink">
        Signing Secret
      </label>
      <div className="flex flex-wrap gap-2">
        <input
          id="hook-signing"
          name="signing_secret"
          type="password"
          autoComplete="off"
          required
          disabled={!owner}
          placeholder={signed ? "Saved · Paste To Replace" : `Paste The Secret From ${name}`}
          className={field}
        />
        <button type="submit" className={secondaryAction} disabled={!owner || pending}>
          Save Secret
        </button>
      </div>
      {signed && <p className="m-0 text-sm text-pw-ink2">Deliveries without a matching signature are refused.</p>}
      <Message state={state} />
    </form>
  );
}

/** Which value of the last delivery fills each booking field, for a tool Prepwon cannot read by itself. */
function Mapping({ tool, view, newest, owner }: { tool: string; view: HookView; newest: HookDelivery; owner: boolean }) {
  const [state, action, pending] = useActionState<BookingHookState, FormData>(saveBookingHook, { ok: null, message: null });
  const mapping = view.tool === tool ? view.mapping : null;
  const pick = (f: (typeof BOOKING_FIELDS)[number]) => mapping?.[f] ?? newest.guess[f] ?? "";
  // A new delivery or a saved change remounts the form, so its choices show what the server now holds.
  const key = `${newest.id}:${view.tool}:${JSON.stringify(view.mapping)}`;
  return (
    <form key={key} action={action} className="flex flex-col gap-3">
      <input type="hidden" name="tool" value={tool} />
      <p className="m-0 text-sm text-pw-ink2">Pick which value fills each field. With a work email, the website can come from it.</p>
      <ul aria-label="Booking Fields" className="m-0 grid list-none gap-3 p-0 xl:grid-cols-2">
        {BOOKING_FIELDS.map((f) => (
          <li key={f} className="flex min-w-0 flex-col gap-1">
            <label htmlFor={`map-${f}`} className="text-sm font-semibold text-pw-ink">
              {BOOKING_FIELD_LABELS[f]}
            </label>
            <select id={`map-${f}`} name={`map_${f}`} defaultValue={pick(f)} className={cn(field, "sm:w-full")} disabled={!owner}>
              <option value="">Not In This Booking</option>
              {newest.fields.map((d) => (
                <option key={d.path} value={d.path}>
                  {d.path}: {short(d.value)}
                </option>
              ))}
              {pick(f) && !newest.fields.some((d) => d.path === pick(f)) && <option value={pick(f)}>{pick(f)}</option>}
            </select>
          </li>
        ))}
      </ul>
      <Message state={state} />
      <div>
        <button type="submit" className={primaryAction} disabled={!owner || pending}>
          Save
        </button>
      </div>
    </form>
  );
}

function WebhookSteps({ tool, view, owner, ready }: { tool: string; view: HookView; owner: boolean; ready: boolean }) {
  const router = useRouter();
  const reader = readerFor(tool);
  const name = tool === "other" ? "Your Booking Tool" : (bookingToolName(tool) ?? "Your Booking Tool");
  const saved = view.tool === tool;
  // Deliveries do not say which tool sent them, so another tool's are not shown here.
  const newest = saved || view.tool === null ? view.deliveries[0] : undefined;
  return (
    <ol aria-label={`Set Up ${name}`} className="m-0 list-none p-0">
      <Step n={1} title="Get Your Webhook Address">
        <Address tool={tool} saved={saved} owner={owner} ready={ready} />
      </Step>
      <Step n={2} title={`Add It In ${name}`}>
        <p className="m-0 max-w-[48rem] text-sm text-pw-ink2">
          {reader?.setup ?? "Add a webhook with this address in your booking tool, set to send each new booking."}
        </p>
        {reader?.signature && <SigningSecret tool={tool} name={name} view={view} owner={owner} />}
      </Step>
      <Step n={3} title="Book A Test Call">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <button type="button" className={secondaryAction} onClick={() => router.refresh()}>
            Check Again
          </button>
          {newest ? (
            <p className="m-0 flex flex-wrap items-center gap-2 text-sm text-pw-ink2">
              Last booking received {new Date(newest.receivedAt).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })}
              <Chip tone={STATUS[newest.status].tone}>{STATUS[newest.status].label}</Chip>
            </p>
          ) : (
            <p className="m-0 text-sm text-pw-ink2">No booking has arrived yet.</p>
          )}
        </div>
        {newest?.status === "incomplete" && (
          <p role="status" className="m-0 rounded-pw-10 bg-pw-warn-bg px-4 py-3 text-sm font-semibold text-pw-warn">
            Not booked yet. Missing: {newest.missing.map((f) => BOOKING_FIELD_LABELS[f]).join(", ")}.
          </p>
        )}
        {newest && (!reader || newest.status === "incomplete") && <Mapping tool={tool} view={view} newest={newest} owner={owner} />}
      </Step>
    </ol>
  );
}

/**
 * The company's booking tool: pick it, then see only the steps for that one.
 * `signIns` holds the sign-in row of each tool that connects by signing in,
 * by tool id. Members see it all without changing it.
 */
export function BookingTools({
  owner,
  ready,
  view,
  error,
  connected,
  initial,
  signIns,
}: {
  owner: boolean;
  ready: boolean;
  view: HookView | null;
  error: string | null;
  connected: string[];
  initial: string | null;
  signIns: Record<string, React.ReactNode>;
}) {
  const [tool, setTool] = useState(initial);
  const hook = view ?? { tool: null, mapping: null, signed: false, deliveries: [] };
  const problem = error && (
    <p role="alert" className="m-0 border-t border-pw-line px-4 py-3 text-sm font-semibold text-pw-warn sm:px-5">
      {error}
    </p>
  );

  if (!tool) {
    return (
      <Panel aria-labelledby="book-title">
        <PanelHead id="book-title" title="Which Tool Do People Book Your Calls With?" />
        <ul aria-label="Booking Tools" className="m-0 grid list-none grid-cols-1 gap-2 px-4 pb-4 min-[420px]:grid-cols-2 sm:px-5 sm:pb-5">
          {BOOKING_TOOLS.map((t) => (
            <li key={t.id} className="min-w-0">
              <button
                type="button"
                onClick={() => setTool(t.id)}
                className="flex min-h-14 w-full cursor-pointer items-center gap-3 rounded-pw-10 border border-pw-line bg-transparent px-3 py-2 text-left text-sm font-bold text-pw-ink transition-colors hover:bg-pw-hl"
              >
                <ToolLogo id={t.id} />
                <span className="min-w-0 flex-1">{t.name}</span>
                {(connected.includes(t.id) || hook.tool === t.id) && <ToolChip connected={connected.includes(t.id)} waiting />}
              </button>
            </li>
          ))}
        </ul>
        {problem}
      </Panel>
    );
  }

  const all = (
    <button type="button" className={cn(secondaryAction, "ml-auto")} onClick={() => setTool(null)}>
      All Tools
    </button>
  );
  // A sign-in row names its tool and state itself.
  if (bookingSetup(tool, hook.tool) !== "webhook") {
    return (
      <Panel aria-labelledby="book-title">
        <PanelHead id="book-title" title="Booking Tool" aside={all} className="items-center" />
        {problem}
        {signIns[tool]}
      </Panel>
    );
  }
  return (
    <Panel aria-labelledby="book-title">
      <div className="flex flex-wrap items-center gap-3 px-4 py-4 sm:px-5">
        <ToolLogo id={tool} />
        <h2 id="book-title" className="m-0 text-base font-extrabold text-pw-ink">
          {bookingToolName(tool)}
        </h2>
        <ToolChip connected={connected.includes(tool)} waiting={hook.tool === tool} />
        {all}
      </div>
      {problem}
      <WebhookSteps key={tool} tool={tool} view={hook} owner={owner} ready={ready} />
    </Panel>
  );
}
