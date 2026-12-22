import type { Job, JobsOptions } from "bullmq";

import { isTerminalFailure } from "./bullmq-policy";

/**
 * `retryAfterMs` on a handler's error (see `JobHandler`): the job's next
 * attempt waits that long, when that is longer than its own backoff.
 */

/** The longest wait honoured. A longer one is ignored: the job keeps its own backoff. */
export const MAX_RETRY_AFTER_MS = 2 * 60_000;

/** The fields of a BullMQ job a wait is decided from. */
type WaitingJob = Pick<Job, "attemptsMade" | "opts">;

/** The wait each failed attempt was given, for its report. Keyed by the attempt's own job object. */
const honoured = new WeakMap<object, number>();

/** The wait an error names. Read by shape, so an error class from any package works. */
function namedWaitMs(error: unknown): number | undefined {
  if (typeof error !== "object" || error === null) return undefined;
  const wait = (error as { retryAfterMs?: unknown }).retryAfterMs;
  // Written so NaN fails it too. Whole milliseconds, never fewer than asked.
  return typeof wait === "number" && wait > 0 && wait <= MAX_RETRY_AFTER_MS ? Math.ceil(wait) : undefined;
}

/** What BullMQ would wait by itself after failed attempt `attempt`. */
function ownBackoffMs(backoff: JobsOptions["backoff"], attempt: number): number {
  if (backoff === undefined) return 0;
  if (typeof backoff === "number") return backoff;
  const delay = backoff.delay ?? 0;
  return backoff.type === "exponential" ? delay * 2 ** (attempt - 1) : delay;
}

/**
 * Make the attempt that just threw `error` wait as long as the error asks.
 *
 * Only this in-memory job changes: BullMQ reads the delay from its options
 * when it moves the job to `delayed`, and never writes them back. So the next
 * attempt has the job's own backoff again, and nothing in Redis carries a
 * backoff an older worker does not know. A backoff type of our own would: that
 * worker throws on it, and the job dies as stalled. `moveToDelayed` would not
 * count the attempt, and `maxStartedAttempts` would kill the job early.
 */
export function waitAsAsked(job: WaitingJob, error: unknown): void {
  const wait = namedWaitMs(error);
  const attempt = job.attemptsMade + 1;
  if (wait === undefined || isTerminalFailure(attempt, job.opts.attempts ?? 1, error)) return;
  if (wait <= ownBackoffMs(job.opts.backoff, attempt)) return;
  job.opts.backoff = { type: "fixed", delay: wait };
  honoured.set(job, wait);
}

/** The wait this failed attempt was given, or `undefined` when it keeps the job's own backoff. */
export function honouredWaitMs(job: object): number | undefined {
  return honoured.get(job);
}
