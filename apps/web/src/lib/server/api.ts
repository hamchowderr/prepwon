/**
 * The API server holds each live call: Recall posts the transcript there and its
 * model reads the numbers. The web app passes the rep's and the prospect's
 * requests through to it, so the browser only ever talks to this origin.
 * Both apps share the control database and the Better Auth secret, so the rep's
 * session cookie signs them in on the API server too.
 */

type Env = Record<string, string | undefined>;

/** The API server's address, e.g. https://api.prepwon.com, or null when it is not set. */
export function apiBase(env: Env = process.env): string | null {
  const url = env.PREPWON_API_URL?.trim().replace(/\/+$/, "");
  return url || null;
}

const PASS_HEADERS = ["content-type", "cache-control", "x-accel-buffering"];

/**
 * Sends one request to the API server and returns its answer as is, body
 * streamed (a file given as a stream goes up the same way), so server-sent events flow through. Only the cookie (when given)
 * and the body's type go upstream; the answer keeps its type and cache headers.
 */
export async function forward(
  path: string,
  init: { method?: string; cookie?: string | null; body?: string | ReadableStream<Uint8Array>; signal?: AbortSignal },
  env: Env = process.env,
  fetcher: typeof fetch = fetch,
): Promise<Response> {
  const base = apiBase(env);
  if (!base) {
    return Response.json({ error: "unavailable", message: "Live calls are not set up on this server yet." }, { status: 503 });
  }
  const headers: Record<string, string> = {};
  if (init.cookie) headers.cookie = init.cookie;
  const file = init.body instanceof ReadableStream;
  if (init.body !== undefined) headers["content-type"] = file ? "application/octet-stream" : "application/json";
  let upstream: Response;
  try {
    upstream = await fetcher(`${base}${path}`, {
      method: init.method ?? "GET",
      headers,
      body: init.body,
      signal: init.signal,
      cache: "no-store",
      // Node asks for this on a streamed body; the browser's types do not know it.
      ...(file && { duplex: "half" }),
    });
  } catch (error) {
    if (init.signal?.aborted) return new Response(null, { status: 499 });
    console.warn(`[live] API server unreachable: ${error instanceof Error ? error.message : String(error)}`);
    return Response.json({ error: "unavailable", message: "The live call service did not answer. Try again in a moment." }, { status: 502 });
  }
  const out = new Headers();
  for (const name of PASS_HEADERS) {
    const value = upstream.headers.get(name);
    if (value) out.set(name, value);
  }
  return new Response(upstream.body, { status: upstream.status, headers: out });
}

/** Path segments from the URL are ids: letters, digits, dash and underscore only. */
export function safeId(id: string): boolean {
  return /^[A-Za-z0-9_-]{1,128}$/.test(id);
}
