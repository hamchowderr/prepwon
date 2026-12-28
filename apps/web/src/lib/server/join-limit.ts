import { RateLimiterMemory } from "rate-limiter-flexible";

/** How many times one network address may ask to join the waitlist in an hour. An office or event shares one address. */
export const JOINS_PER_HOUR = 30;

/**
 * Counts waitlist requests by network address, in this server's memory: the app
 * runs as one instance, and a restart starting the counts again is harmless.
 */
export function joinLimit(points = JOINS_PER_HOUR) {
  const limiter = new RateLimiterMemory({ points, duration: 3600 });
  return {
    /** Whether this request is still within the limit. */
    async allows(request: Request): Promise<boolean> {
      // The proxy in front of the app writes the caller's own address last; anything before it is what the caller claims.
      const address = request.headers.get("x-forwarded-for")?.split(",").at(-1)?.trim() || "unknown";
      return limiter.consume(address).then(
        () => true,
        () => false,
      );
    },
  };
}
