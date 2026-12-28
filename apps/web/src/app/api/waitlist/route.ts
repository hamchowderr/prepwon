import { BetaError } from "@prepwon/db";
import { readConfig } from "@/lib/server/config";
import { joinLimit } from "@/lib/server/join-limit";
import { services } from "@/lib/server/services";

export const dynamic = "force-dynamic";

const limit = joinLimit();

/**
 * Puts an email on the closed beta's waitlist, from the sign-in page after it
 * was refused. `company` is a field people never see: a form that fills it is
 * a bot, and gets the same answer without being added. `ref` is the share code
 * of the friend whose link brought them. `builds`, `calls` and `crm` are the
 * beta form's answers; one that is not a listed choice is dropped. The answer says their place in line,
 * how many friends joined with their link, and the link to share.
 */
export async function POST(request: Request): Promise<Response> {
  if (!(await limit.allows(request))) return Response.json({ error: "Too many sign-ups came from your network. Try again in an hour." }, { status: 429 });
  let body: { email?: unknown; website?: unknown; company?: unknown; ref?: unknown; builds?: unknown; calls?: unknown; crm?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return Response.json({ error: "Send the email as JSON." }, { status: 400 });
  }
  if (typeof body.email !== "string") return Response.json({ error: "Enter your work email." }, { status: 400 });
  if (typeof body.company === "string" && body.company.trim()) return Response.json({ ok: true });
  const website = typeof body.website === "string" ? body.website : null;
  const ref = typeof body.ref === "string" ? body.ref : null;
  try {
    const { beta } = await services();
    const signup = await beta.join(body.email, website, ref, { builds: body.builds, calls: body.calls, crm: body.crm });
    const standing = await beta.placeOf(signup.email);
    if (!standing || !signup.referralCode) return Response.json({ ok: true });
    const share = `${readConfig().siteURL}/start?${new URLSearchParams({ ref: signup.referralCode }).toString()}`;
    return Response.json({ ok: true, place: standing.place, friends: standing.friends, shareUrl: share });
  } catch (error) {
    if (error instanceof BetaError) return Response.json({ error: error.message }, { status: 400 });
    console.error("[waitlist] Could not add a sign-up", error);
    return Response.json({ error: "We couldn't add you just now. Try again in a minute." }, { status: 503 });
  }
}
