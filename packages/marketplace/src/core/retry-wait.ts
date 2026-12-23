import type { EngineContext } from "./ports";

/**
 * How long a job's next attempt waits when the marketplace says "not before"
 * (FUT-7876). The engine puts the wait on the error it throws
 * (`retryAfterMs`), and the queue's driver waits that long instead of the
 * job's own backoff.
 *
 * A row still owed is queued again by its sweep once it is old enough. A wait
 * that kept the job alive past that age would have two jobs on one row, so
 * such a wait is not carried and the job runs on its own backoff.
 */

/** A job's own backoff, and the age at which a sweep queues its row again. */
export interface SweptJobTiming {
  /** The first backoff; each later one is twice the one before. */
  backoffMs: number;
  /** Counted from the row's own date (the moment the work was asked for). */
  sweepAgeMs: number;
}

/** The jobs whose rows a sweep queues again: the blueprints and the sweeps read their times here. */
export const SWEPT_JOBS = {
  fetchOrder: { backoffMs: 5_000, sweepAgeMs: 2 * 60_000 },
  outbound: { backoffMs: 30_000, sweepAgeMs: 10 * 60_000 },
  catalogue: { backoffMs: 10_000, sweepAgeMs: 10 * 60_000 },
  availability: { backoffMs: 10_000, sweepAgeMs: 10 * 60_000 },
  categories: { backoffMs: 10_000, sweepAgeMs: 10 * 60_000 },
  disputeAnswer: { backoffMs: 10_000, sweepAgeMs: 10 * 60_000 },
} as const satisfies Record<string, SweptJobTiming>;

/** What the wait has to fit in. */
export interface RetryRoom {
  job: SweptJobTiming;
  /** The date the sweep judges the row by; null counts as past its age. */
  askedAt: Date | null;
  /** OPTIONAL. The work is worthless this long after `askedAt` (a cancellation's answer window). */
  windowMs?: number | null;
}

/** The job's own backoffs still to come after the wait that follows failed attempt `attempt`. */
function backoffsAfter(job: SweptJobTiming, attempt: { attempt: number; maxAttempts: number }): number {
  let total = 0;
  for (let next = attempt.attempt + 1; next < attempt.maxAttempts; next += 1) total += job.backoffMs * 2 ** (next - 1);
  return total;
}

/**
 * The wait a retry carries: the marketplace's, when the job's last attempt
 * would still start before the row's sweep queues it again (and the wait ends
 * inside the answer window, where there is one); else undefined.
 */
export function waitThatFits(
  ctx: EngineContext,
  retryAfterMs: number | undefined,
  room: RetryRoom,
  attempt: { attempt: number; maxAttempts: number },
): number | undefined {
  if (retryAfterMs === undefined || room.askedAt === null) return undefined;
  const endsAt = ctx.ports.clock.now().getTime() - room.askedAt.getTime() + retryAfterMs;
  const inWindow = endsAt < (room.windowMs ?? Number.POSITIVE_INFINITY);
  return inWindow && endsAt + backoffsAfter(room.job, attempt) < room.job.sweepAgeMs ? retryAfterMs : undefined;
}
