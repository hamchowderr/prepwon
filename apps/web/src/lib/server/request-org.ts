import { type SignedInUser, signedInUser } from "@prepwon/auth";
import type { ControlDb, UserOrg } from "@prepwon/db";
import { services } from "./services";
import { currentOrg } from "./setup";
import { ORG_COOKIE } from "./team";

/** The open company's id from a Cookie header (pw_org), or null. */
export function openOrgId(cookieHeader: string | null): string | null {
  for (const part of (cookieHeader ?? "").split(";")) {
    const [name, ...rest] = part.trim().split("=");
    if (name === ORG_COOKIE) return decodeURIComponent(rest.join("=")) || null;
  }
  return null;
}

/** The company a signed-in user has open: the one in pw_org if they belong to it, else their first. */
export function orgForUser(control: ControlDb, userId: string, cookieHeader: string | null): Promise<UserOrg | null> {
  return currentOrg(control, userId, openOrgId(cookieHeader));
}

/**
 * For API routes the web app passes on to the API server: the signed-in user's
 * open company, or the response to send instead (401 signed out, 404 no company).
 */
export async function requestOrg(request: Request): Promise<{ org: UserOrg; user: SignedInUser } | { error: Response }> {
  const { auth, control } = await services();
  const user = await signedInUser(auth, request.headers);
  if (!user) return { error: Response.json({ error: "unauthorized" }, { status: 401 }) };
  const org = await orgForUser(control, user.id, request.headers.get("cookie"));
  if (!org) return { error: Response.json({ error: "not_found" }, { status: 404 }) };
  return { org, user };
}
