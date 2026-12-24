import { RateLimiterMemory } from 'rate-limiter-flexible';

/** How many websites one person may have read in a day, before and after their company is set up. */
export const READS_PER_DAY = 20;

/**
 * Counts paid website reads by person, in this server's memory: it runs as one
 * instance, and a restart starting the counts again is harmless.
 */
export function readLimit(points = READS_PER_DAY) {
  const limiter = new RateLimiterMemory({ points, duration: 86_400 });
  return (userId: string): Promise<boolean> =>
    limiter.consume(userId).then(
      () => true,
      () => false,
    );
}
