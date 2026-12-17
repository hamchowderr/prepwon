"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { services } from "@/lib/server/services";
import { requireUser } from "@/lib/server/session";
import { ORG_COOKIE } from "@/lib/server/team";

/** Opens another organisation the signed-in user belongs to. */
export async function switchOrg(form: FormData): Promise<void> {
  const user = await requireUser();
  const orgId = String(form.get("orgId") ?? "");
  const { control } = await services();
  const orgs = await control.orgsForUser(user.id);
  if (orgs.some((o) => o.id === orgId)) {
    (await cookies()).set(ORG_COOKIE, orgId, { httpOnly: true, sameSite: "lax", path: "/", secure: process.env.NODE_ENV === "production", maxAge: 60 * 60 * 24 * 365 });
  }
  redirect("/app");
}
