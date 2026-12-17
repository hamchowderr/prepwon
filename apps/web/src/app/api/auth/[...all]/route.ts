import { services } from "@/lib/server/services";

export const dynamic = "force-dynamic";

/** Better Auth's endpoints (send code, sign in, session, sign out) under /api/auth. */
async function handle(request: Request): Promise<Response> {
  let svc;
  try {
    svc = await services();
  } catch (error) {
    console.error("[auth] Sign-in could not start", error);
    return Response.json(
      { code: "NOT_SET_UP", message: "Sign-in is not set up on this server yet. Try again later." },
      { status: 503 },
    );
  }
  return svc.auth.handler(request);
}

export { handle as GET, handle as POST };
