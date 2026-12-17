"use client";

import { useActionState } from "react";
import { Panel, PanelHead, primaryAction, secondaryAction } from "@/components/app/parts";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { type TeamState, teamAction } from "./actions";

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

const ROLE = { owner: "Owner", member: "Member" } as const;

const field =
  "min-h-11 rounded-[8px] border-pw-ink3 bg-pw-surface px-3.5 text-base text-pw-ink placeholder:text-pw-ink3 focus-visible:border-pw-accent focus-visible:ring-pw-accent/30 md:text-base";
const select = "min-h-11 rounded-[8px] border border-pw-ink3 bg-pw-surface px-3 text-base text-pw-ink";
const small = cn(secondaryAction, "min-h-9 px-3");

/**
 * Who is on the team. Owners invite by email, change roles and remove people;
 * members see the list only.
 */
export function TeamPanel({ me, owner, members, invites }: { me: string; owner: boolean; members: TeamMember[]; invites: TeamInvite[] }) {
  const [state, action, pending] = useActionState<TeamState, FormData>(teamAction, { result: null });
  const result = state.result;
  return (
    <Panel>
      <PanelHead title="Team" aside={owner ? undefined : "Only Owners Change The Team"} />
      <div className="flex flex-col gap-4 px-5 pb-5">
        {result && (
          <p role="status" className={cn("m-0 text-sm font-semibold", result.ok ? "text-pw-ink" : "text-pw-warn")}>
            {result.ok ? (result.message ?? "Saved.") : result.error}
          </p>
        )}
        <ul aria-label="Team Members" className="m-0 flex list-none flex-col divide-y divide-pw-line border-y border-pw-line p-0">
          {members.map((m) => (
            <li key={m.userId} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3">
              <span className="grid min-w-0 flex-1 basis-48 leading-tight">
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
                      className={cn(select, "min-h-9")}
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
        {invites.length > 0 && (
          <div className="flex flex-col gap-2">
            <h3 className="m-0 text-sm font-bold text-pw-ink">Invited</h3>
            <ul aria-label="Pending Invites" className="m-0 flex list-none flex-col gap-2 p-0">
              {invites.map((i) => (
                <li key={i.id} className="flex flex-wrap items-center gap-x-3 gap-y-2">
                  <span className="min-w-0 flex-1 basis-48 truncate text-sm text-pw-ink">{i.email}</span>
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
          </div>
        )}
        {owner && (
          <form action={action} aria-label="Invite A Teammate" className="flex flex-col gap-3">
            <input type="hidden" name="intent" value="invite" />
            <div className="grid gap-3 sm:grid-cols-[1fr_9rem]">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="invite-email" className="text-sm font-bold text-pw-ink">
                  Teammate&apos;s Email
                </Label>
                <Input id="invite-email" name="email" type="email" autoComplete="off" placeholder="sam@youragency.com" className={field} required />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="invite-role" className="text-sm font-bold text-pw-ink">
                  Role
                </Label>
                <select id="invite-role" name="role" defaultValue="member" className={select}>
                  <option value="member">Member</option>
                  <option value="owner">Owner</option>
                </select>
              </div>
            </div>
            <p className="m-0 text-sm text-pw-ink2">They get an email and join when they sign in with that address. Members work calls and deals; owners also change connections and the team.</p>
            <div>
              <button type="submit" className={primaryAction} disabled={pending}>
                {pending ? "Sending…" : "Send Invite"}
              </button>
            </div>
          </form>
        )}
      </div>
    </Panel>
  );
}
