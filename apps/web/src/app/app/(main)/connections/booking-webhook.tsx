"use client";

import { BOOKING_FIELD_LABELS, BOOKING_FIELDS, BOOKING_TOOLS, bookingToolName, readerFor } from "@prepwon/domain";
import { useRouter } from "next/navigation";
import { useActionState, useState } from "react";
import { Chip, Panel, PanelHead, primaryAction, secondaryAction } from "@/components/app/parts";
import type { HookDelivery, HookView } from "@/lib/server/booking-hook";
import { cn } from "@/lib/utils";
import { type BookingAddressState, type BookingHookState, makeBookingAddress, saveBookingHook } from "./actions";

const select = "min-h-11 w-full min-w-0 rounded-[8px] border border-pw-ink3 bg-pw-surface px-3 text-base text-pw-ink sm:w-80";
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

function Address({ owner, ready }: { owner: boolean; ready: boolean }) {
  const [state, action, pending] = useActionState<BookingAddressState, FormData>(makeBookingAddress, { address: null, error: null });
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex flex-col gap-3">
      <p className="m-0 text-sm text-pw-ink2">
        Paste the webhook address into your booking tool, set to send each new booking. Making a new address stops the old one working.
      </p>
      {state.address ? (
        <div className="flex flex-col gap-2">
          <label htmlFor="hook-address" className="text-sm font-semibold text-pw-ink">
            Webhook Address
          </label>
          <div className="flex flex-wrap gap-2">
            <input
              id="hook-address"
              readOnly
              value={state.address}
              onFocus={(e) => e.currentTarget.select()}
              className="min-h-11 min-w-0 flex-1 basis-64 rounded-[8px] border border-pw-ink3 bg-pw-surface px-3 font-mono text-sm text-pw-ink"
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
          <p className="m-0 text-xs text-pw-ink3">This address holds a key, so it is shown only now. Keep it in your booking tool.</p>
        </div>
      ) : (
        <form action={action}>
          <button type="submit" className={primaryAction} disabled={!owner || !ready || pending}>
            Make Webhook Address
          </button>
        </form>
      )}
      {state.error && (
        <p role="alert" className="m-0 text-sm font-semibold text-pw-warn">
          {state.error}
        </p>
      )}
      {!ready && <p className="m-0 text-xs text-pw-ink3">Not set up on this server yet</p>}
    </div>
  );
}

function Mapping({ owner, view, newest }: { owner: boolean; view: HookView; newest: HookDelivery | undefined }) {
  const [state, action, pending] = useActionState<BookingHookState, FormData>(saveBookingHook, { ok: null, message: null });
  const router = useRouter();
  const [tool, setTool] = useState(view.tool ?? "");
  const reader = readerFor(tool);
  const toolName = bookingToolName(tool);
  // A ready-made reader needs no mapping; the rows show only for other tools, or when the reader could not fill a field.
  const showRows = Boolean(newest) && (!reader || newest?.status === "incomplete");
  const pick = (field: (typeof BOOKING_FIELDS)[number]) => view.mapping?.[field] ?? newest?.guess[field] ?? "";
  // A new delivery or a saved change remounts the form, so its choices show what the server now holds.
  const key = `${newest?.id ?? 0}:${view.tool}:${view.signed}:${JSON.stringify(view.mapping)}`;
  return (
    <form key={key} action={action} className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <label htmlFor="hook-tool" className="text-sm font-semibold text-pw-ink">
          Booking Tool
        </label>
        <select id="hook-tool" name="tool" value={tool} onChange={(e) => setTool(e.target.value)} className={select} disabled={!owner}>
          <option value="" disabled>
            Pick Your Tool
          </option>
          {BOOKING_TOOLS.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
      </div>

      {reader && (
        <div className="flex flex-col gap-3 rounded-[10px] bg-pw-panel px-4 py-3">
          <p className="m-0 text-sm font-semibold text-pw-ink">Set Up In {toolName}</p>
          <p className="m-0 text-sm text-pw-ink2">{reader.setup}</p>
          {reader.signature && (
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
              <label htmlFor="hook-signing" className="text-sm font-semibold text-pw-ink">
                Signing Secret
              </label>
              <input
                id="hook-signing"
                name="signing_secret"
                type="password"
                autoComplete="off"
                disabled={!owner}
                placeholder={view.signed ? "Saved · Paste To Replace" : `Paste The Secret From ${toolName}`}
                className="min-h-11 w-full min-w-0 rounded-[8px] border border-pw-ink3 bg-pw-surface px-3 text-base text-pw-ink placeholder:text-pw-ink3 sm:w-80"
              />
            </div>
          )}
          {reader.signature && view.signed && <p className="m-0 text-xs text-pw-ink3">Deliveries without a matching signature are refused.</p>}
        </div>
      )}

      <div className="flex flex-col gap-3 border-t border-pw-line pt-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="m-0 text-base font-bold text-pw-ink">Send A Test</h3>
          {newest && <Chip tone={STATUS[newest.status].tone}>{STATUS[newest.status].label}</Chip>}
        </div>
        {newest ? (
          <p className="m-0 text-sm text-pw-ink2">
            The last booking your tool sent, {new Date(newest.receivedAt).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })}.{" "}
            {showRows
              ? "Pick which of its values fills each field. A full name, or a first and last name, is enough. With a work email, the website can come from it."
              : `Prepwon reads ${toolName} bookings by itself, so there is nothing to map.`}
          </p>
        ) : (
          <p className="m-0 text-sm text-pw-ink2">No booking has arrived yet. Book a test call in your booking tool, then press Check Again.</p>
        )}
        {newest?.status === "incomplete" && (
          <p role="status" className="m-0 rounded-[10px] bg-pw-warn-bg px-4 py-3 text-sm font-semibold text-pw-warn">
            Not booked yet. Missing: {newest.missing.map((f) => BOOKING_FIELD_LABELS[f]).join(", ")}.
          </p>
        )}
        {newest && showRows && (
          <ul aria-label="Booking Fields" className="m-0 flex list-none flex-col divide-y divide-pw-line p-0">
            {BOOKING_FIELDS.map((field) => (
              <li key={field} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-2">
                <label htmlFor={`map-${field}`} className="text-sm font-semibold text-pw-ink">
                  {BOOKING_FIELD_LABELS[field]}
                </label>
                <select id={`map-${field}`} name={`map_${field}`} defaultValue={pick(field)} className={select} disabled={!owner}>
                  <option value="">Not In This Booking</option>
                  {newest.fields.map((f) => (
                    <option key={f.path} value={f.path}>
                      {f.path}: {short(f.value)}
                    </option>
                  ))}
                  {pick(field) && !newest.fields.some((f) => f.path === pick(field)) && <option value={pick(field)}>{pick(field)}</option>}
                </select>
              </li>
            ))}
          </ul>
        )}
        {/* Fields that are not shown keep their saved paths. */}
        {!showRows && BOOKING_FIELDS.map((field) => view.mapping?.[field] && <input key={field} type="hidden" name={`map_${field}`} value={view.mapping[field]} />)}
      </div>

      {state.message && (
        <p role="status" className={cn("m-0 text-sm font-semibold", state.ok ? "text-pw-ink" : "text-pw-warn")}>
          {state.message}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button type="submit" className={primaryAction} disabled={!owner || pending}>
          Save
        </button>
        <button type="button" className={secondaryAction} onClick={() => router.refresh()}>
          Check Again
        </button>
      </div>
    </form>
  );
}

/**
 * The company's booking webhook: the address its booking tool posts to, and
 * Send A Test, which shows the last delivery and lets the owner map its
 * fields. Members see it without changing it.
 */
export function BookingWebhook({ owner, ready, view, error }: { owner: boolean; ready: boolean; view: HookView | null; error: string | null }) {
  return (
    <Panel aria-labelledby="book-title">
      <PanelHead id="book-title" title="Bookings" aside="From your booking tool · one address for the whole company" />
      <div className="flex flex-col gap-5 px-5 pb-5">
        <p className="m-0 text-sm text-pw-ink2">
          Each booking brings the prospect&apos;s answers from your form. Prepwon researches the business and writes the report before the call.
        </p>
        <Address owner={owner} ready={ready} />
        {error && (
          <p role="alert" className="m-0 rounded-[10px] bg-pw-warn-bg px-4 py-3 text-sm font-semibold text-pw-warn">
            {error}
          </p>
        )}
        {view && <Mapping owner={owner} view={view} newest={view.deliveries[0]} />}
      </div>
    </Panel>
  );
}
