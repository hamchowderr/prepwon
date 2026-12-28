"use client";

import { useActionState, useState } from "react";
import { LocalTime } from "@/components/app/local-time";
import { Pager } from "@/components/app/pager";
import { PageTitle, Panel, primaryAction, secondaryAction } from "@/components/app/parts";
import { SidePanel } from "@/components/app/side-panel";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NEXT_BATCH } from "@/lib/beta-waitlist";
import { pageOf } from "@/lib/paging";
import type { WaitlistView } from "@/lib/server/beta-admin";
import { cn } from "@/lib/utils";
import { type WaitlistState, waitlistAction } from "./actions";

const field =
  "min-h-11 rounded-pw-8 border-pw-ink3 bg-pw-surface px-3.5 text-base text-pw-ink placeholder:text-pw-ink3 focus-visible:border-pw-accent focus-visible:ring-pw-accent/30 md:text-base";
const small = cn(secondaryAction, "min-h-9 px-3");

/** Waiting people shown at a time: full rows of two or three. */
const WAITING_A_PAGE = 6;

type Row = WaitlistView["approved"][number];

function Person({ row, when, friends, answers }: { row: Row; when: string; friends?: number; answers?: string }) {
  return (
    <span className="grid min-w-0 flex-1 gap-0.5 leading-tight">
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

type Open = "add" | "decided" | null;

/**
 * The waitlist: who is waiting, by place in line, a page at a time, with Approve
 * and Decline on each. Letting someone in directly and who was already decided
 * open beside it.
 */
export function WaitlistPanels({ view, query }: { view: WaitlistView; query: Record<string, string | undefined> }) {
  const [open, setOpen] = useState<Open>(null);
  const [state, action, pending] = useActionState<WaitlistState & { from: Open }, FormData>(
    async (prev, form) => {
      const next = await waitlistAction(prev, form);
      if (form.get("intent") === "add" && next.result?.ok) setOpen(null);
      return { ...next, from: open };
    },
    { result: null, from: null },
  );
  const { rows: waiting, ...page } = pageOf(view.waiting, query.waiting, WAITING_A_PAGE);
  // What went wrong shows where it was pressed; what worked shows on the page and in the panel that is still open.
  const message = (where: Open) => {
    const { result, from } = state;
    if (!result || (where !== null && from !== where) || (where === null && from !== null && !result.ok)) return null;
    return (
      <p role="status" className={cn("m-0 text-sm font-semibold", result.ok ? "text-pw-ink" : "text-pw-warn")}>
        {result.ok ? result.message : result.error}
      </p>
    );
  };
  return (
    <>
      <PageTitle
        title="Beta Waitlist"
        lede="People who asked to join prepwon. Approve lets them sign in and emails them the link."
        aside={
          <div className="flex flex-wrap gap-2">
            <SidePanel
              title="Past Decisions"
              open={open === "decided"}
              onOpenChange={(to) => setOpen(to ? "decided" : null)}
              trigger={
                <button type="button" className={cn(secondaryAction, "px-3 max-sm:px-2.5 max-sm:text-[0.8125rem]")}>
                  Past Decisions
                </button>
              }
            >
              {message("decided")}
              {(["approved", "declined"] as const).map((status) => {
                const { rows, ...decided } = pageOf(view[status], query[status]);
                const title = status === "approved" ? "Approved" : "Declined";
                return (
                  <section key={status} aria-labelledby={`${status}-title`} className="border-b border-pw-line pb-3 last:border-b-0">
                    <h3 id={`${status}-title`} className="m-0 pb-1 text-base font-extrabold text-pw-ink">
                      {title} <span className="text-sm font-normal text-pw-ink3">{view[status].length}</span>
                    </h3>
                    {rows.length === 0 ? (
                      <p className="m-0 text-sm text-pw-ink2">{status === "approved" ? "Nobody approved yet." : "Nobody declined."}</p>
                    ) : (
                      <ul aria-label={title} className="m-0 flex list-none flex-col divide-y divide-pw-line p-0">
                        {rows.map((row) => (
                          <li key={row.email} className="flex items-center gap-3 py-2.5">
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
                    <div className="-mx-4 sm:-mx-5">
                      <Pager of={decided} param={status} query={query} label={title} />
                    </div>
                  </section>
                );
              })}
            </SidePanel>
            <SidePanel
              title="Let Someone In"
              open={open === "add"}
              onOpenChange={(to) => setOpen(to ? "add" : null)}
              trigger={
                <button type="button" className={cn(secondaryAction, "px-3 max-sm:px-2.5 max-sm:text-[0.8125rem]")}>
                  Let Someone In
                </button>
              }
            >
              <form action={action} className="flex flex-col gap-3">
                <input type="hidden" name="intent" value="add" />
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="add-email" className="text-sm font-bold text-pw-ink">
                    Work Email
                  </Label>
                  <Input id="add-email" name="email" type="email" required placeholder="sam@youragency.com" className={field} />
                </div>
                {message("add")}
                <button type="submit" className={cn(primaryAction, "self-start")} disabled={pending}>
                  Approve And Email Them
                </button>
              </form>
            </SidePanel>
            {view.waiting.length > 0 && (
              <form action={action}>
                <input type="hidden" name="intent" value="next" />
                <button type="submit" className={cn(secondaryAction, "px-3 max-sm:px-2.5 max-sm:text-[0.8125rem]")} disabled={pending}>
                  Let In Next {Math.min(NEXT_BATCH, view.waiting.length)}
                </button>
              </form>
            )}
          </div>
        }
      />
      {message(null)}
      {waiting.length === 0 ? (
        <p className="m-0 text-sm text-pw-ink2">Nobody is waiting. New sign-ups from prepwon.com show up here.</p>
      ) : (
        <section aria-labelledby="waiting-title" className="flex flex-col gap-3">
          <h2 id="waiting-title" className="m-0 text-base font-extrabold text-pw-ink">
            Waiting <span className="text-sm font-normal text-pw-ink3">{view.waiting.length}</span>
          </h2>
          <ol aria-label="Waiting" className="m-0 grid list-none auto-rows-fr gap-3 p-0 sm:grid-cols-2 xl:grid-cols-3">
            {waiting.map(({ signup: row, place, friends }) => (
              <li key={row.email}>
                <Panel className="flex h-full flex-col justify-between gap-4 p-4">
                  <span className="flex gap-3">
                    <span className="shrink-0 text-sm leading-tight font-bold text-pw-ink2 tabular-nums" aria-label={`Place ${place}`}>
                      #{place}
                    </span>
                    <Person row={row} when="Joined" friends={friends} answers={view.answers[row.email]} />
                  </span>
                  <form action={action} className="grid grid-cols-2 gap-2">
                    <input type="hidden" name="email" value={row.email} />
                    <button type="submit" name="intent" value="approve" className={primaryAction} disabled={pending} aria-label={`Approve ${row.email}`}>
                      Approve
                    </button>
                    <button type="submit" name="intent" value="decline" className={secondaryAction} disabled={pending} aria-label={`Decline ${row.email}`}>
                      Decline
                    </button>
                  </form>
                </Panel>
              </li>
            ))}
          </ol>
          <Pager of={page} param="waiting" query={query} label="Waiting" />
        </section>
      )}
    </>
  );
}
