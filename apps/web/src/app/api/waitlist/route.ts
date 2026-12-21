import { BetaError } from "@prepwon/db";
import { services } from "@/lib/server/services";

export const dynamic = "force-dynamic";

/**
 * Puts an email on the closed beta's waitlist, from the sign-in page after it
 * was refused. `company` is a field people never see: a form that fills it is
 * a bot, and gets the same answer without being added.
 */
export async function POST(request: Request): Promise<Response> {
  let body: { email?: unknown; website?: unknown; company?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return Response.json({ error: "Send the email as JSON." }, { status: 400 });
  }
  if (typeof body.email !== "string") return Response.json({ error: "Enter your work email." }, { status: 400 });
  if (typeof body.company === "string" && body.company.trim()) return Response.json({ ok: true });
  const website = typeof body.website === "string" ? body.website : null;
  try {
    const { beta } = await services();
    await beta.join(body.email, website);
    return Response.json({ ok: true });
  } catch (error) {
    if (error instanceof BetaError) return Response.json({ error: error.message }, { status: 400 });
    console.error("[waitlist] Could not add a sign-up", error);
    return Response.json({ error: "We couldn't add you just now. Try again in a minute." }, { status: 503 });
  }
}
