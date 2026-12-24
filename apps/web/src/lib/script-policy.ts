/** Sent with every answer: only this app may frame its pages. */
export const BASE_POLICY = "frame-ancestors 'self'; base-uri 'self'; object-src 'none'";

/** Carries a page's one-time code to the server parts that write a script of their own. */
export const CODE_HEADER = "x-nonce";

/**
 * A page's policy: the browser runs only scripts that carry this page's
 * one-time code, and the ones those scripts load. React needs `eval` while
 * developing, never in a build.
 */
export const pagePolicy = (code: string, developing = process.env.NODE_ENV === "development") =>
  `${BASE_POLICY}; script-src 'nonce-${code}' 'strict-dynamic'${developing ? " 'unsafe-eval'" : ""}`;
