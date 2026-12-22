"use client";

import { useActionState } from "react";
import { LocalTime } from "@/components/app/local-time";
import { Panel, PanelHead, primaryAction, secondaryAction } from "@/components/app/parts";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NEXT_BATCH } from "@/lib/beta-waitlist";
import type { WaitlistView } from "@/lib/server/beta-admin";
import { cn } from "@/lib/utils";
import { type WaitlistState, waitlistAction } from "./actions";

const field =
  "min-h-11 rounded-pw-8 border-pw-ink3 bg-pw-surface px-3.5 text-base text-pw-ink placeholder:text-pw-ink3 focus-visible:border-pw-accent focus-visible:ring-pw-accent/30 md:text-base";
const small = cn(secondaryAction, "min-h-9 px-3");
const smallPrimary = cn(primaryAction, "min-h-9 px-3");

type Row = WaitlistView["approved"][number];

function Person({ row, when, friends, answers }: { row: Row; when: string; friends?: number; answers?: string }) {
  return (
    <span className="grid min-w-0 flex-1 basis-56 leading-tight">
      <span className="text-sm font-semibold text-pw-ink [overflow-wrap:anywhere]">{row.email}</span>
      {answers ? (
        <span data-testid="beta-answers" className="text-xs text-pw-ink2">
          {answers}
        </span>
      ) : null}
      <span className="text-xs text-pw-ink3">
        {row.website ? `${row.website} · ` : ""}
        {when} <LocalTime iso={row.decidedAt ?? row.createdAt} />
        {friends ? ` · ${friends} ${friends === 1 ? "friend" : "friends"} joined` : ""}
      </span>
    </span>
  );
}

/**
 * The waitlist: waiting people by place in line with Approve and Decline and
 * a button for the next 10, a box to let someone in directly, then who was decided.
 */
export function WaitlistPanels({ view }: { view: WaitlistView }) {
  const [state, action, pending] = useActionState<WaitlistState, FormData>(waitlistAction, { result: null });
  const result = state.result;
  return (
    <div className="flex flex-col gap-5">
      {result && (
        <p role="status" className={cn("m-0 text-sm font-semibold", result.ok ? "text-pw-ink" : "text-pw-warn")}>
          {result.ok ? result.message : result.error}
        </p>
      )}
      <Panel aria-labelledby="waiting-title">
        <PanelHead id="waiting-title" title="Waiting" aside={`${view.waiting.length} ${view.waiting.length === 1 ? "Person" : "People"}`} />
        <div className="px-5 pb-5">
          {view.waiting.length === 0 ? (
            <p className="m-0 text-sm text-pw-ink2">Nobody is waiting. New sign-ups from prepwon.com show up here.</p>
          ) : (
            <>
              <form action={action} className="mb-1">
                <input type="hidden" name="intent" value="next" />
                <button type="submit" className={smallPrimary} disabled={pending}>
                  Let In Next {Math.min(NEXT_BATCH, view.waiting.length)}
                </button>
              </form>
              <ol aria-label="Waiting" className="m-0 flex list-none flex-col divide-y divide-pw-line p-0">
                {view.waiting.map(({ signup: row, place, friends }) => (
                  <li key={row.email} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3">
                    <span className="w-9 shrink-0 text-sm font-bold text-pw-ink2 tabular-nums" aria-label={`Place ${place}`}>
                      #{place}
                    </span>
                    <Person row={row} when="Joined" friends={friends} answers={view.answers[row.email]} />
                    <form action={action} className="flex gap-2">
                      <input type="hidden" name="email" value={row.email} />
                      <button type="submit" name="intent" value="approve" className={smallPrimary} disabled={pending} aria-label={`Approve ${row.email}`}>
                        Approve
                      </button>
                      <button type="submit" name="intent" value="decline" className={small} disabled={pending} aria-label={`Decline ${row.email}`}>
                        Decline
                      </button>
                    </form>
                  </li>
                ))}
              </ol>
            </>
          )}
        </div>
      </Panel>

      <Panel aria-labelledby="add-title">
        <PanelHead id="add-title" title="Let Someone In" />
        <form action={action} className="flex flex-wrap items-end gap-3 px-5 pb-5">
          <input type="hidden" name="intent" value="add" />
          <div className="flex min-w-0 flex-1 basis-64 flex-col gap-1.5">
            <Label htmlFor="add-email" className="text-sm font-bold text-pw-ink">
              Work Email
            </Label>
            <Input id="add-email" name="email" type="email" required placeholder="sam@youragency.com" className={field} />
          </div>
          <button type="submit" className={primaryAction} disabled={pending}>
            Approve and Email Them
          </button>
        </form>
      </Panel>

      {(["approved", "declined"] as const).map((status) => {
        const rows = view[status];
        const title = status === "approved" ? "Approved" : "Declined";
        return (
          <Panel key={status} aria-labelledby={`${status}-title`}>
            <PanelHead id={`${status}-title`} title={title} aside={String(rows.length)} />
            <div className="px-5 pb-5">
              {rows.length === 0 ? (
                <p className="m-0 text-sm text-pw-ink2">{status === "approved" ? "Nobody approved yet." : "Nobody declined."}</p>
              ) : (
                <ul aria-label={title} className="m-0 flex list-none flex-col divide-y divide-pw-line p-0">
                  {rows.map((row) => (
                    <li key={row.email} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3">
                      <Person row={row} when={title} answers={view.answers[row.email]} />
                      {status === "declined" && (
                        <form action={action}>
                          <input type="hidden" name="email" value={row.email} />
                          <button type="submit" name="intent" value="approve" className={small} disabled={pending} aria-label={`Approve ${row.email}`}>
                            Approve
                          </button>
                        </form>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Panel>
        );
      })}
    </div>
  );
}
