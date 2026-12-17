/**
 * Shared Firecrawl plumbing for the Mastra tools.
 *
 * Every tool needs the same three-attempt exponential backoff, the same list of
 * retryable statuses, the same SSL fallback, cancellation, and progress
 * reporting, so it lives in one module the tools compose rather than in each
 * tool.
 *
 * ## Cancellation
 *
 * The Firecrawl JS SDK at 4.41.0 accepts no `AbortSignal`: neither
 * `FirecrawlClientOptions` nor any per-call options type carries one, and the
 * string `signal` does not appear in `node_modules/firecrawl/dist/index.js`
 * outside of unrelated prose. So a signal cannot be *forwarded*; it can only be
 * *raced*. {@link raceAbort} rejects as soon as the signal fires, which returns
 * control to the agent immediately, and {@link delay} makes the backoff and
 * poll sleeps abortable so a cancelled run never waits out a retry. The HTTP
 * request already in flight is left to finish and be discarded — that is the
 * ceiling the SDK sets, not a choice made here.
 */
import { Firecrawl } from 'firecrawl';

/** Total attempts per call, matching `FirecrawlService`. */
const MAX_ATTEMPTS = 3;

/** First backoff step; doubles per attempt (1s, 2s). */
const BASE_DELAY_MS = 1_000;

/**
 * Statuses worth another attempt: rate limiting and the gateway's own
 * transient failures. Ported verbatim from `FirecrawlService`.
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
 * Discriminator on every progress event written to the tool stream.
 *
 * The enrich-row workflow reads it to forward these events from the agent's
 * stream onto its own step stream, where a run's consumer picks them up.
 */
const FIRECRAWL_PROGRESS_TYPE = 'firecrawl-progress';

/**
 * Minimal structural view of the tool writer.
 *
 * `ToolExecutionContext.writer` is a `ToolStream`, but typing against the class
 * would force every test to build one. The tools only ever call `write`, so
 * that is all this asks for.
 */
export interface ProgressWriter {
  write(data: unknown): Promise<void>;
}

/**
 * Shape written for every Firecrawl call so a consumer can render sources.
 *
 * `groupId` is never set by a tool: the enrich-row workflow adds it when it
 * forwards the event, so a consumer can tell which research group read what.
 */
export interface FirecrawlProgressEvent {
  type: typeof FIRECRAWL_PROGRESS_TYPE;
  message: string;
  sourceUrl?: string;
  groupId?: string;
}

/** Whether `value` is a {@link FirecrawlProgressEvent}. */
export function isFirecrawlProgressEvent(value: unknown): value is FirecrawlProgressEvent {
  return (
    typeof value === 'object' &&
    value !== null &&
    (value as { type?: unknown }).type === FIRECRAWL_PROGRESS_TYPE &&
    typeof (value as { message?: unknown }).message === 'string'
  );
}

/**
 * Build a Firecrawl client for one tool call.
 *
 * A client is an API key and an axios instance, so building one per call costs
 * nothing next to the request it is about to make, and it keeps the tools free
 * of module-level state that a test would have to reset between cases.
 *
 * `FIRECRAWL_API_URL`, when set, is the API origin the client calls instead of
 * the SDK's default (`https://api.firecrawl.dev`), such as a self-hosted
 * Firecrawl. Unset or empty leaves the default.
 */
export function firecrawlClient(): Firecrawl {
  const apiKey = process.env.FIRECRAWL_API_KEY;

  if (!apiKey) {
    throw new Error('FIRECRAWL_API_KEY is not set, so the Firecrawl tools cannot run.');
  }

  const apiUrl = process.env.FIRECRAWL_API_URL?.trim();

  return new Firecrawl(apiUrl ? { apiKey, apiUrl } : { apiKey });
}

/** The reason an aborted signal carries, or a standard `AbortError` if it has none. */
function abortReason(signal: AbortSignal): unknown {
  return signal.reason ?? new DOMException('The operation was aborted.', 'AbortError');
}

/**
 * Reject as soon as `signal` aborts, without waiting for `work` to settle.
 *
 * `work` keeps running; nothing can stop it (see the module comment). The point
 * is that the caller stops *waiting*.
 */
function raceAbort<T>(work: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return work;
  signal.throwIfAborted();

  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(abortReason(signal));
    signal.addEventListener('abort', onAbort, { once: true });

    const cleanup = () => signal.removeEventListener('abort', onAbort);

    work.then(
      (value) => {
        cleanup();
        resolve(value);
      },
      (error: unknown) => {
        cleanup();
        reject(error);
      }
    );
  });
}

/** `setTimeout` that rejects instead of finishing when `signal` aborts. */
export function delay(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    if (signal?.aborted) {
      reject(abortReason(signal));
      return;
    }

    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);

    function onAbort() {
      clearTimeout(timer);
      reject(abortReason(signal as AbortSignal));
    }

    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

function errorStatus(error: unknown): number | undefined {
  return (error as { status?: number })?.status;
}

function errorMessage(error: unknown): string {
  return (error as { message?: string })?.message ?? '';
}

/**
 * Whether the API refused the call for rate limiting.
 *
 * The one failure that is safe to retry on a call that is not idempotent: a
 * 429 means the request was turned away before any work started, while a 502,
 * 503 or 504 from the gateway says nothing about whether the upstream did the
 * work anyway.
 */
export function isRateLimited(error: unknown): boolean {
  return errorStatus(error) === 429;
}

/** Whether another attempt could plausibly succeed. */
function isRetryable(error: unknown): boolean {
  const status = errorStatus(error);
  if (status !== undefined && RETRYABLE_STATUSES.has(status)) return true;

  const message = errorMessage(error).toLowerCase();
  return RETRYABLE_MESSAGES.some((fragment) => message.includes(fragment));
}

/**
 * Whether the failure looks like a certificate problem.
 *
 * Ported from `FirecrawlService.scrapeUrl`, which retries such a failure once
 * with `skipTlsVerification`. Kept as a named export so the scrape tool can
 * make that decision explicitly instead of hiding it inside the retry loop —
 * relaxing TLS is a deliberate act, not a backoff step.
 */
export function isSslError(error: unknown): boolean {
  const message = errorMessage(error);

  return (
    message.includes('SSL error') ||
    message.includes('certificate') ||
    (errorStatus(error) === 500 && message.includes('SSL'))
  );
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
  async acquire(signal?: AbortSignal): Promise<void> {
    for (;;) {
      signal?.throwIfAborted();
      const now = Date.now();
      if (this.pausedUntil > now) {
        await delay(this.pausedUntil - now, signal);
        continue;
      }
      const limit = this.limit();
      if (limit <= 0) return;
      this.starts = this.starts.filter((t) => t > now - WINDOW_MS);
      if (this.starts.length < limit) {
        this.starts.push(now);
        return;
      }
      await delay(this.starts[0]! + WINDOW_MS - now, signal);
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

export interface RetryOptions {
  /** Cancels the wait between attempts and the wait for the current attempt. */
  signal?: AbortSignal;
  /** Short label used in the retry warning, e.g. `search "acme pricing"`. */
  label: string;
  /**
   * Which failures earn another attempt. Defaults to the transient statuses and
   * transport errors above; a non-idempotent call narrows it to
   * {@link isRateLimited} so a retry can never start the work twice.
   */
  retryIf?: (error: unknown) => boolean;
}

/**
 * Run `operation`, retrying transient failures with exponential backoff.
 *
 * Every attempt first waits its turn under the per-minute pace
 * ({@link FirecrawlPace}). A 429 that names its reset time is retried after
 * that time, up to five attempts, instead of on the short backoff.
 *
 * Unlike `FirecrawlService.search`, a run that exhausts its attempts throws
 * rather than returning an empty list. A tool that silently answers "nothing
 * found" after three gateway errors teaches the model that the web has no
 * answer, which is the one conclusion it must not draw from an outage; the
 * error reaches the model as a tool failure it can report or route around.
 */
export async function withFirecrawlRetry<T>(
  operation: (attempt: number) => Promise<T>,
  { signal, label, retryIf = isRetryable }: RetryOptions
): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    signal?.throwIfAborted();
    await pace.acquire(signal);

    try {
      return await raceAbort(operation(attempt), signal);
    } catch (error) {
      if (signal?.aborted) throw error;
      const limited = isRateLimited(error);
      const attempts = limited ? RATE_LIMIT_ATTEMPTS : MAX_ATTEMPTS;
      if (!retryIf(error) || attempt >= attempts - 1) throw error;

      const reset = limited ? rateLimitResetMs(error) : null;
      const wait = reset ?? BASE_DELAY_MS * 2 ** attempt;
      // Every other caller would be refused too, so all of them wait for the reset.
      if (reset !== null) pace.pause(Date.now() + reset);
      console.warn(
        `Firecrawl ${label} failed (attempt ${attempt + 1}/${attempts}), retrying in ${wait}ms:`,
        errorStatus(error) ?? errorMessage(error)
      );
      await delay(wait, signal);
    }
  }
}

/**
 * Emit one progress event on the tool stream.
 *
 * `sourceUrl` is omitted rather than written as `undefined` so a consumer can
 * test for the key. A write that fails is swallowed: the stream is a side
 * channel for the UI, and a closed one must not turn a successful scrape into a
 * tool error.
 */
export async function reportProgress(
  writer: ProgressWriter | undefined,
  message: string,
  sourceUrl?: string
): Promise<void> {
  if (!writer) return;

  const event: FirecrawlProgressEvent = { type: FIRECRAWL_PROGRESS_TYPE, message };
  if (sourceUrl) event.sourceUrl = sourceUrl;

  try {
    await writer.write(event);
  } catch {
    // A closed or broken stream is not a tool failure.
  }
}
