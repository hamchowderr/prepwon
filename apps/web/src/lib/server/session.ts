import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { signedInUser, type SignedInUser } from "@prepwon/auth";
import type { UserOrg } from "@prepwon/db";
import { services } from "./services";
import { currentOrg } from "./setup";

/** The signed-in user, or a redirect to /sign-in. */
export async function requireUser(): Promise<SignedInUser> {
  const { auth } = await services();
  const user = await signedInUser(auth, await headers());
  if (!user) redirect("/sign-in");
  return user;
}

/** The signed-in user and their organisation; sends a user with none to setup. */
export async function requireOrg(): Promise<{ user: SignedInUser; org: UserOrg }> {
  const user = await requireUser();
  const { control } = await services();
  const org = await currentOrg(control, user.id);
  if (!org) redirect("/app/setup");
  return { user, org };
}
