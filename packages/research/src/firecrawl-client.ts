/**
 * The Firecrawl client, and the pacing and retries every call goes through.
 */
import { Firecrawl } from 'firecrawl';

/** Total attempts per call. */
const MAX_ATTEMPTS = 3;

/** First backoff step; doubles per attempt (1s, 2s). */
const BASE_DELAY_MS = 1_000;

/**
 * Statuses worth another attempt: rate limiting and the gateway's own
 * transient failures.
 */
const RETRYABLE_STATUSES = new Set([429, 502, 503, 504]);

/** Attempts for a call Firecrawl refused for rate limiting: each waits out the reset Firecrawl names. */
const RATE_LIMIT_ATTEMPTS = 5;

/** Longest wait for a rate limit to reset; Firecrawl's window is one minute. */
const MAX_RESET_WAIT_MS = 65_000;

/** Calls per minute when `FIRECRAWL_RATE_PER_MIN` is unset: under the plan's 30, so retries have room. */
const DEFAULT_RATE_PER_MIN = 25;

const WINDOW_MS = 60_000;

/** Transport failures that surface as a message rather than a status. */
const RETRYABLE_MESSAGES = ['network error', 'server is unreachable'];

/**
 * Build a Firecrawl client for one call.
 *
 * A client is an API key and an axios instance, so building one per call costs
 * nothing next to the request it is about to make, and leaves no module-level
 * state for a test to reset between cases.
 *
 * `FIRECRAWL_API_URL`, when set, is the API origin the client calls instead of
 * the SDK's default (`https://api.firecrawl.dev`), such as a self-hosted
 * Firecrawl. Unset or empty leaves the default.
 */
export function firecrawlClient(): Firecrawl {
  const apiKey = process.env.FIRECRAWL_API_KEY;

  if (!apiKey) {
    throw new Error('FIRECRAWL_API_KEY is not set, so no page can be read.');
  }

  const apiUrl = process.env.FIRECRAWL_API_URL?.trim();

  return new Firecrawl(apiUrl ? { apiKey, apiUrl } : { apiKey });
}

const delay = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

function errorStatus(error: unknown): number | undefined {
  return (error as { status?: number })?.status;
}

function errorMessage(error: unknown): string {
  return (error as { message?: string })?.message ?? '';
}

/** Whether another attempt could plausibly succeed. */
function isRetryable(error: unknown): boolean {
  const status = errorStatus(error);
  if (status !== undefined && RETRYABLE_STATUSES.has(status)) return true;

  const message = errorMessage(error).toLowerCase();
  return RETRYABLE_MESSAGES.some((fragment) => message.includes(fragment));
}

/**
 * Paces every Firecrawl call in this process.
 *
 * Firecrawl limits requests per minute per team, and every organisation's
 * reports run on the one operator key, so the limit belongs to the process,
 * not to a report. A sliding window holds the start time of each call in the
 * last minute; a call that would go over waits until the oldest one leaves the
 * window. A 429 that names its reset time pauses every caller until then.
 */
class FirecrawlPace {
  private starts: number[] = [];
  private pausedUntil = 0;

  /** Calls allowed per minute; 0 or less turns pacing off. Read on every call. */
  private limit(): number {
    const raw = Number(process.env.FIRECRAWL_RATE_PER_MIN?.trim() || DEFAULT_RATE_PER_MIN);
    return Number.isFinite(raw) ? Math.floor(raw) : DEFAULT_RATE_PER_MIN;
  }

  /** Resolves when one more call may start, and counts it. */
  async acquire(): Promise<void> {
    for (;;) {
      const now = Date.now();
      if (this.pausedUntil > now) {
        await delay(this.pausedUntil - now);
        continue;
      }
      const limit = this.limit();
      if (limit <= 0) return;
      this.starts = this.starts.filter((t) => t > now - WINDOW_MS);
      if (this.starts.length < limit) {
        this.starts.push(now);
        return;
      }
      await delay(this.starts[0]! + WINDOW_MS - now);
    }
  }

  /** Holds every caller back until `until` (ms since the epoch). */
  pause(until: number): void {
    this.pausedUntil = Math.max(this.pausedUntil, until);
  }

  reset(): void {
    this.starts = [];
    this.pausedUntil = 0;
  }
}

const pace = new FirecrawlPace();

/** Forgets every call and pause; for tests. */
export function resetFirecrawlPace(): void {
  pace.reset();
}

/**
 * How long Firecrawl asked a rate-limited caller to wait, in ms, or null.
 *
 * Its 429 message reads "... please retry after 23s, resets at ...". One
 * second is added so the retry lands after the reset, not on it.
 */
export function rateLimitResetMs(error: unknown): number | null {
  const match = /retry after (\d+(?:\.\d+)?)\s*s/i.exec(errorMessage(error));
  if (!match) return null;
  return Math.min(Math.ceil(Number(match[1]) * 1000) + 1_000, MAX_RESET_WAIT_MS);
}

/**
 * Run `operation`, retrying transient failures with exponential backoff.
 *
 * Every attempt first waits its turn under the per-minute pace
 * ({@link FirecrawlPace}). A 429 that names its reset time is retried after
 * that time, up to five attempts, instead of on the short backoff.
 *
 * A call that runs out of attempts throws, so an outage never reads as "nothing
 * found".
 *
 * @param label  Names the call in the retry warning, e.g. `search "acme pricing"`.
 */
export async function withFirecrawlRetry<T>(operation: () => Promise<T>, { label }: { label: string }): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    await pace.acquire();

    try {
      return await operation();
    } catch (error) {
      const limited = errorStatus(error) === 429;
      const attempts = limited ? RATE_LIMIT_ATTEMPTS : MAX_ATTEMPTS;
      if (!isRetryable(error) || attempt >= attempts - 1) throw error;

      const reset = limited ? rateLimitResetMs(error) : null;
      const wait = reset ?? BASE_DELAY_MS * 2 ** attempt;
      // Every other caller would be refused too, so all of them wait for the reset.
      if (reset !== null) pace.pause(Date.now() + reset);
      console.warn(
        `Firecrawl ${label} failed (attempt ${attempt + 1}/${attempts}), retrying in ${wait}ms:`,
        errorStatus(error) ?? errorMessage(error)
      );
      await delay(wait);
    }
  }
}
