import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { signedInUser, type SignedInUser } from "@prepwon/auth";
import type { UserOrg } from "@prepwon/db";
import { services } from "./services";
import { ORG_COOKIE, orgsForSignedIn } from "./team";

/** The signed-in user, or a redirect to /sign-in. */
export async function requireUser(): Promise<SignedInUser> {
  const { auth } = await services();
  const user = await signedInUser(auth, await headers());
  if (!user) redirect("/sign-in");
  return user;
}

/**
 * The signed-in user and the organisation they have open (joining any that
 * invited their email first); sends a user with none to setup. `orgs` is
 * every organisation they belong to, for the switcher. Read once per request:
 * the layout and the page both ask.
 */
export const requireOrg = cache(async (): Promise<{ user: SignedInUser; org: UserOrg; orgs: UserOrg[] }> => {
  const user = await requireUser();
  const { control } = await services();
  const { orgs, org } = await orgsForSignedIn(control, user, (await cookies()).get(ORG_COOKIE)?.value);
  if (!org) redirect("/app/setup");
  return { user, org, orgs };
});
