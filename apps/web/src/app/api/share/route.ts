import { signedInUser } from "@prepwon/auth";
import { services } from "@/lib/server/services";
import { currentOrg } from "@/lib/server/setup";

export const dynamic = "force-dynamic";

const signedOut = () => Response.json({ error: "Sign in again to get your link." }, { status: 401 });

/** The signed-in person's share link, how many friends joined with it, and whether friends wait for a spot. */
export async function GET(request: Request): Promise<Response> {
  const { auth, beta, config } = await services();
  const user = await signedInUser(auth, request.headers);
  if (!user) return signedOut();
  const { code, friends } = await beta.shareOf(user.email);
  const shareUrl = `${config.siteURL}/start?${new URLSearchParams({ ref: code }).toString()}`;
  return Response.json({ shareUrl, friends, waitlist: config.signUps === "waitlist" }, { headers: { "cache-control": "no-store" } });
}

/**
 * Credits the friend whose link brought someone who just signed up without the
 * waitlist. Someone who already has a company is not new, so nobody is credited.
 */
export async function POST(request: Request): Promise<Response> {
  const body = (await request.json().catch(() => null)) as { ref?: unknown } | null;
  if (typeof body?.ref !== "string") return Response.json({ error: "Send the share code as JSON." }, { status: 400 });
  const { auth, beta, control } = await services();
  const user = await signedInUser(auth, request.headers);
  if (!user) return signedOut();
  if (await currentOrg(control, user.id, null)) return Response.json({ credited: false });
  return Response.json({ credited: await beta.creditSignUp(user.email, body.ref) });
}
