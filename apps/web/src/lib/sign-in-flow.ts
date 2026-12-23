/** Pieces of the sign-in page that hold no React, so they can be tested alone. */
export const CODE_LENGTH = 6;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isEmail(value: string): boolean {
  return EMAIL.test(value);
}

/** Where a fresh sign-in goes: setup with the website from /start, or the app. */
export function afterSignInPath(website: string): string {
  if (!website) return "/app";
  return `/app/setup?${new URLSearchParams({ website }).toString()}`;
}

/** Better Auth's error codes in words that say what to do next. */
export function signInErrorMessage(error: { code?: string; status?: number; message?: string }): string {
  switch (error.code) {
    case "INVALID_OTP":
      return "That code isn't right. Check the email and type it again.";
    case "OTP_EXPIRED":
      return "That code has expired. Press “Send a new code”.";
    case "TOO_MANY_ATTEMPTS":
      return "Too many tries with that code. Press “Send a new code”.";
    case "NOT_SET_UP":
      return "Sign-in is not set up on this server yet. Try again later.";
  }
  if (error.status === 429) return "Too many tries. Wait a minute, then try again.";
  return "We couldn't do that just now. Try again in a minute.";
}

/** True when sign-in refused a new email because prepwon is a closed beta. */
export function isWaitlistRefusal(error: { code?: string } | null | undefined): boolean {
  return error?.code === "BETA_WAITLIST";
}

/** Places each friend who joins with your link moves you up (matches the server's SPOTS_PER_FRIEND). */
export const SPOTS_PER_FRIEND = 5;

/** Where someone stands on the waitlist, when the server said. */
export type WaitlistPlace = { place: number; friends: number; shareUrl: string };

export type JoinResult = ({ ok: true } & Partial<WaitlistPlace>) | { ok: false; error: string };

/** The beta form's answers as they arrive in the link from prepwon.com: choice keys, checked by the server. */
export type WaitlistAnswers = { builds?: string; calls?: string; crm?: string };

/**
 * Puts the email on the beta waitlist through /api/waitlist; `ref` is a friend's
 * share code and `answers` the beta form's answers. Empty values are left out.
 */
export async function joinWaitlist(
  email: string,
  website: string,
  fetcher: typeof fetch = fetch,
  ref = "",
  answers: WaitlistAnswers = {},
): Promise<JoinResult> {
  const given = Object.fromEntries(Object.entries(answers).filter(([, value]) => value));
  try {
    const res = await fetcher("/api/waitlist", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email, website, ...(ref ? { ref } : {}), ...given }),
    });
    if (res.ok) {
      const body = (await res.json().catch(() => ({}))) as Partial<WaitlistPlace>;
      const known = typeof body.place === "number" && typeof body.shareUrl === "string";
      return known ? { ok: true, place: body.place, friends: body.friends ?? 0, shareUrl: body.shareUrl } : { ok: true };
    }
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    return { ok: false, error: body.error || "We couldn't add you just now. Try again in a minute." };
  } catch {
    return { ok: false, error: "We couldn't add you just now. Try again in a minute." };
  }
}

/** The sign-in page's line for someone new: with sign-ups open there is no waitlist to mention. */
export const newHere = (signUps: "waitlist" | "open") =>
  signUps === "waitlist" ? "New here? prepwon is in a closed beta, so new emails join the waitlist first. " : "";
