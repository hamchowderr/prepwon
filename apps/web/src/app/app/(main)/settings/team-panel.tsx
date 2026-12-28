"use client";

import type { OwnOpening } from "@prepwon/domain";
import { useActionState } from "react";
import { Pager } from "@/components/app/pager";
import { Panel, PanelHead, primaryAction, secondaryAction } from "@/components/app/parts";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { pageOf } from "@/lib/paging";
import { cn } from "@/lib/utils";
import { type TeamState, teamAction } from "./actions";
import { OpeningLines } from "./opening-lines";

export interface TeamMember {
  userId: string;
  email: string;
  name: string;
  role: "owner" | "member";
}
export interface TeamInvite {
  id: string;
  email: string;
  role: "owner" | "member";
}
type Page<T> = ReturnType<typeof pageOf<T>>;

const ROLES = [
  { id: "member", label: "Member", can: "Works calls and deals, and connects their own calendar." },
  { id: "owner", label: "Owner", can: "Also changes connections, the prospect page and the team." },
] as const;
const ROLE = { owner: "Owner", member: "Member" } as const;

const field =
  "min-h-11 rounded-pw-8 border-pw-ink3 bg-pw-surface px-3.5 text-base text-pw-ink placeholder:text-pw-ink3 focus-visible:border-pw-accent focus-visible:ring-pw-accent/30 md:text-base";
const select = "min-h-9 rounded-pw-8 border border-pw-line bg-pw-surface px-2 text-sm text-pw-ink";
const small = cn(secondaryAction, "min-h-9 px-3");
const row = "flex flex-wrap items-center gap-x-3 gap-y-2 py-2.5";

function Initial({ of }: { of: string }) {
  return (
    <span aria-hidden="true" className="grid size-9 flex-none place-items-center rounded-full bg-pw-hl text-sm font-bold text-pw-ink">
      {of.charAt(0).toUpperCase()}
    </span>
  );
}

/**
 * Who is on the team, with the invite form under the list. Owners invite by
 * email, change roles, remove people and word how calls open; members see the list only.
 */
export function TeamPanel({ me, owner, opening, members, invites }: {
  me: string;
  owner: boolean;
  /** The team's own first lines for a call; null when they could not be loaded. */
  opening: OwnOpening | null;
  members: Page<TeamMember>;
  invites: Page<TeamInvite>;
}) {
  const [state, action, pending] = useActionState<TeamState, FormData>(teamAction, { result: null });
  const result = state.result;
  const query = {
    tab: "account",
    members: members.page > 1 ? String(members.page) : undefined,
    invites: invites.page > 1 ? String(invites.page) : undefined,
  };
  return (
    <Panel className="flex min-w-0 flex-col">
      <PanelHead title="Team" aside={owner ? opening && <OpeningLines saved={opening} /> : "Only Owners Change The Team"} />
      {result && (
        <p role="status" className={cn("m-0 px-4 pb-2 text-sm font-semibold sm:px-5", result.ok ? "text-pw-ink" : "text-pw-warn")}>
          {result.ok ? (result.message ?? "Saved.") : result.error}
        </p>
      )}
      <div className="flex flex-1 flex-col gap-4 px-4 pb-5 sm:px-5">
        <div className="flex min-w-0 flex-col gap-4">
          <div>
            <ul aria-label="Team Members" className="m-0 flex list-none flex-col divide-y divide-pw-line p-0">
              {members.rows.map((m) => (
                <li key={m.userId} className={row}>
                  <Initial of={m.name || m.email} />
                  <span className="grid min-w-0 flex-1 basis-40 leading-tight">
                    <span className="text-sm font-semibold text-pw-ink [overflow-wrap:anywhere]">
                      {m.name || m.email}
                      {m.userId === me && <span className="font-normal text-pw-ink3"> (You)</span>}
                    </span>
                    {m.name && <span className="truncate text-xs text-pw-ink3">{m.email}</span>}
                  </span>
                  {owner ? (
                    <div className="flex items-center gap-2">
                      <form action={action}>
                        <input type="hidden" name="intent" value="role" />
                        <input type="hidden" name="userId" value={m.userId} />
                        <select
                          name="role"
                          aria-label={`Role for ${m.name || m.email}`}
                          defaultValue={m.role}
                          className={select}
                          onChange={(e) => e.currentTarget.form?.requestSubmit()}
                          disabled={pending}
                        >
                          <option value="owner">Owner</option>
                          <option value="member">Member</option>
                        </select>
                      </form>
                      {m.userId !== me && (
                        <form action={action}>
                          <input type="hidden" name="intent" value="remove" />
                          <input type="hidden" name="userId" value={m.userId} />
                          <button type="submit" className={small} disabled={pending} aria-label={`Remove ${m.name || m.email}`}>
                            Remove
                          </button>
                        </form>
                      )}
                    </div>
                  ) : (
                    <span className="text-sm text-pw-ink2">{ROLE[m.role]}</span>
                  )}
                </li>
              ))}
            </ul>
            <Pager of={members} param="members" query={query} label="Team Members" />
          </div>
          {invites.total > 0 && (
            <div>
              <h3 className="m-0 text-sm font-bold text-pw-ink">Invited</h3>
              <ul aria-label="Pending Invites" className="m-0 flex list-none flex-col divide-y divide-pw-line p-0">
                {invites.rows.map((i) => (
                  <li key={i.id} className={row}>
                    <span className="min-w-0 flex-1 basis-40 truncate text-sm text-pw-ink">{i.email}</span>
                    <span className="text-sm text-pw-ink2">{ROLE[i.role]}</span>
                    {owner && (
                      <form action={action}>
                        <input type="hidden" name="intent" value="revoke" />
                        <input type="hidden" name="inviteId" value={i.id} />
                        <button type="submit" className={small} disabled={pending} aria-label={`Cancel invite for ${i.email}`}>
                          Cancel Invite
                        </button>
                      </form>
                    )}
                  </li>
                ))}
              </ul>
              <Pager of={invites} param="invites" query={query} label="Pending Invites" />
            </div>
          )}
        </div>
        {owner && (
          <form action={action} aria-label="Invite A Teammate" className="flex min-w-0 flex-1 flex-col justify-between gap-4 border-t border-pw-line pt-4">
            <input type="hidden" name="intent" value="invite" />
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="invite-email" className="text-sm font-bold text-pw-ink">
                Teammate&apos;s Email
              </Label>
              <Input id="invite-email" name="email" type="email" autoComplete="off" placeholder="sam@youragency.com" className={field} required />
            </div>
            <fieldset className="m-0 grid min-w-0 gap-2 border-0 p-0 sm:grid-cols-2">
              <legend className="mb-1.5 p-0 text-sm font-bold text-pw-ink">Role</legend>
              {ROLES.map((r) => (
                <label
                  key={r.id}
                  className="flex cursor-pointer items-start gap-2.5 rounded-pw-8 border border-pw-line p-3 hover:bg-pw-hl has-checked:border-pw-accent has-checked:bg-pw-hl"
                >
                  <input type="radio" name="role" value={r.id} defaultChecked={r.id === "member"} aria-label={r.label} className="mt-0.5 size-4 flex-none accent-pw-accent" />
                  <span className="grid gap-0.5 leading-snug">
                    <span className="text-sm font-bold text-pw-ink">{r.label}</span>
                    <span className="text-xs text-pw-ink2">{r.can}</span>
                  </span>
                </label>
              ))}
            </fieldset>
            <div className="grid items-center gap-2 sm:grid-cols-2">
              <button type="submit" className={primaryAction} disabled={pending}>
                {pending ? "Sending…" : "Send Invite"}
              </button>
              <p className="m-0 text-xs text-pw-ink2 sm:px-3">They get an email and join when they sign in with that address.</p>
            </div>
          </form>
        )}
      </div>
    </Panel>
  );
}
