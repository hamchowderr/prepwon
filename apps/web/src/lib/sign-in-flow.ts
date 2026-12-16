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
