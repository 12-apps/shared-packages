/**
 * The `@12-apps/jobs` retry rule on a fake clock (FUT-7876), for a suite that
 * needs a queue honouring `retryAfterMs`. It only stands in for the BullMQ
 * driver: the driver's own tests are what prove the rule.
 */

const SECOND = 1_000;
const MAX_WAIT_MS = 120 * SECOND;

export type Attempt = { attempt: number; maxAttempts: number };

/** The longer of the job's own exponential backoff and a valid wait of at most two minutes. */
function delayAfter(backoffMs: number, attempt: number, error: { retryAfterMs?: unknown }): number {
  const own = backoffMs * 2 ** (attempt - 1);
  const asked = error.retryAfterMs;
  const valid = typeof asked === "number" && Number.isFinite(asked) && asked > 0 && asked <= MAX_WAIT_MS;
  return valid ? Math.max(own, asked) : own;
}

/**
 * Run a job as its queue would: three attempts from `startMs`, the clock moved
 * by each delay, `during` called every four seconds of a wait. `endedAt` is
 * when its last run was made.
 */
export async function throughQueue<T>(
  job: { backoffMs: number; run: (attempt: Attempt) => Promise<T>; at: (ms: number) => void; startMs?: number },
  during: () => Promise<void> = async () => undefined,
): Promise<{ outcome: T; endedAt: number }> {
  let elapsed = job.startMs ?? 0;
  for (let attempt = 1; attempt < 3; attempt += 1) {
    try {
      return { outcome: await job.run({ attempt, maxAttempts: 3 }), endedAt: elapsed };
    } catch (error) {
      const next = elapsed + delayAfter(job.backoffMs, attempt, error as { retryAfterMs?: unknown });
      for (let tick = elapsed + 4 * SECOND; tick < next; tick += 4 * SECOND) {
        job.at(tick);
        await during();
      }
      // eslint-disable-next-line test-flakiness/no-global-state-mutation -- a local of this call, not state shared between cases
      elapsed = next;
      job.at(elapsed);
    }
  }
  return { outcome: await job.run({ attempt: 3, maxAttempts: 3 }), endedAt: elapsed };
}

/** A job waiting its turn, `dueMs` after the start. */
interface Due<T> {
  payload: T;
  dueMs: number;
  attempt: number;
}

/**
 * Run several jobs as one queue would, earliest first, each with three attempts
 * and its own waits, until none is left. `taken` answers the jobs queued since it
 * was last asked, which join the others at once. Returns every run as
 * `[startMs, payload, what it did]`; a run to be made again reads `retry`.
 */
export async function drainQueue<T, R extends { kind: string }>(
  queue: { backoffMs: number; run: (payload: T, attempt: Attempt) => Promise<R>; at: (ms: number) => void; taken: () => readonly T[] },
  jobs: readonly { payload: T; atMs: number }[],
): Promise<[number, T, R | "retry"][]> {
  const due: Due<T>[] = jobs.map(({ payload, atMs }) => ({ payload, dueMs: atMs, attempt: 1 }));
  const runs: [number, T, R | "retry"][] = [];
  while (due.length > 0) {
    const next = due.reduce((first, job) => (job.dueMs < first.dueMs ? job : first));
    due.splice(due.indexOf(next), 1);
    queue.at(next.dueMs);
    try {
      runs.push([next.dueMs, next.payload, await queue.run(next.payload, { attempt: next.attempt, maxAttempts: 3 })]);
    } catch (error) {
      if (next.attempt === 3) throw error;
      runs.push([next.dueMs, next.payload, "retry"]);
      const delay = delayAfter(queue.backoffMs, next.attempt, error as { retryAfterMs?: unknown });
      due.push({ ...next, dueMs: next.dueMs + delay, attempt: next.attempt + 1 });
    }
    due.push(...queue.taken().map((payload) => ({ payload, dueMs: next.dueMs, attempt: 1 })));
  }
  return runs;
}
