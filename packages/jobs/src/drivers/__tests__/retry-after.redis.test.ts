import { env } from "node:process";

import { Queue, Worker, type Job } from "bullmq";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { clearJobs, defineJob } from "../../core/registry";
import type { AnyJobDefinition, JobContext, JobDriver, JobLogger } from "../../core/types";
import { createBullMqJobDriver } from "../bullmq";
import { parseRedisUrl } from "../redis-url";

/* eslint-disable test-flakiness/no-test-isolation, test-flakiness/no-random-data --
   `beforeEach` gives every case its own queue and empties what it records; and the
   clock is the subject here: the time between two real starts is what is measured. */

/**
 * FUT-7876 on a real Redis: what `retry-after.test.ts` cannot show, since it
 * stops at the delay BullMQ computes. CI has no Redis, so without the variable
 * below this file is skipped and says so.
 *
 *   JOBS_TEST_REDIS_URL   a throwaway Redis, e.g. redis://127.0.0.1:6390
 *
 * [guard] marks a case that already held before FUT-7876.
 */
const REDIS_URL = env.JOBS_TEST_REDIS_URL ?? "";
const live = REDIS_URL !== "";

if (!live) console.info("[jobs] retry-after on a real Redis skipped: set JOBS_TEST_REDIS_URL.");

const PREFIX = `retry-after-${process.pid}`;
const NAME = "acme.send";
const OWN_MS = 50;
const WAIT_MS = 1_200;
const silent: JobLogger = { info: () => undefined, warn: () => undefined, error: () => undefined };

describe.skipIf(!live)("a job waiting out retryAfterMs, on a real Redis", () => {
  const connection = live ? parseRedisUrl(REDIS_URL) : { host: "127.0.0.1", port: 6379 };
  const starts: { at: number; attempt: number }[] = [];
  const drivers: JobDriver[] = [];
  const plainWorkers: Worker[] = [];
  const state = { queue: "", failures: 1, inspect: undefined as unknown as Queue, runs: 0 };

  /** The one job under test: it asks for a wait on its first `state.failures` runs, then succeeds. */
  function definition(): AnyJobDefinition {
    const handle = async (_payload: unknown, context: JobContext) => {
      starts.push({ at: Date.now(), attempt: context.attempt });
      if (starts.length <= state.failures) throw Object.assign(new Error("asked again too soon"), { retryAfterMs: WAIT_MS });
    };
    const job = defineJob<unknown>({ name: NAME, queue: state.queue, attempts: 3, backoff: { type: "exponential", delayMs: OWN_MS }, handle });
    return job.definition as unknown as AnyJobDefinition;
  }

  async function startDriver(job: AnyJobDefinition): Promise<JobDriver> {
    const driver = createBullMqJobDriver({ redisUrl: REDIS_URL, prefix: PREFIX, logger: silent });
    drivers.push(driver);
    await driver.start([job]);
    return driver;
  }

  /** The queue's one job, once it waits in the delayed set. */
  const waiting = () =>
    vi.waitFor(
      async () => {
        const [job] = await state.inspect.getDelayed();
        if (!job || job.attemptsMade === 0) throw new Error("not waiting yet");
        return job as Job;
      },
      { timeout: 5_000, interval: 5 },
    );
  const settled = (set: "completed" | "failed", count = 1) =>
    vi.waitFor(async () => expect(await state.inspect.getJobCountByTypes(set)).toBe(count), { timeout: 10_000, interval: 20 });

  beforeEach(() => {
    clearJobs();
    starts.length = 0;
    state.runs += 1;
    state.failures = 1;
    state.queue = `q${state.runs}`;
    state.inspect = new Queue(state.queue, { connection, prefix: PREFIX });
  });
  afterEach(async () => {
    await Promise.all([...drivers.splice(0).map((driver) => driver.stop()), ...plainWorkers.splice(0).map((worker) => worker.close())]);
    await state.inspect.obliterate({ force: true });
    await state.inspect.close();
  });
  afterAll(() => clearJobs());

  it("starts the next attempt only after the wait, and leaves the stored backoff as it was enqueued", async () => {
    const job = definition();
    await (await startDriver(job)).enqueue(job, {}, {});
    const stored = await waiting();
    expect(stored.delay).toBe(WAIT_MS);
    expect(stored.opts.backoff).toEqual({ type: "exponential", delay: OWN_MS });
    await settled("completed");
    expect(starts.map((start) => start.attempt)).toEqual([1, 2]);
    expect(starts[1]!.at - starts[0]!.at).toBeGreaterThanOrEqual(WAIT_MS);
  });

  it("holds the dedupe key through the wait: a second enqueue adds no job, and the waiting one still runs", async () => {
    const job = definition();
    const driver = await startDriver(job);
    await driver.enqueue(job, {}, { dedupeKey: "row-1" });
    const first = await waiting();
    await driver.enqueue(job, {}, { dedupeKey: "row-1" });
    expect(await state.inspect.getDeduplicationJobId("row-1")).toBe(first.id);
    expect(await state.inspect.getJobCountByTypes("waiting", "active", "delayed", "prioritized")).toBe(1);
    expect(first.delay).toBe(WAIT_MS);
    await settled("completed");
    expect(starts).toHaveLength(2);
    // Finished: the same work can be queued again.
    await driver.enqueue(job, {}, { dedupeKey: "row-1" });
    await settled("completed", 2);
  });

  it("outlives the worker that asked for it: another one runs the next attempt, after the wait", async () => {
    const job = definition();
    const first = await startDriver(job);
    await first.enqueue(job, {}, {});
    await waiting();
    await first.stop();
    await startDriver(job);
    await settled("completed");
    expect(starts.map((start) => start.attempt)).toEqual([1, 2]);
    expect(starts[1]!.at - starts[0]!.at).toBeGreaterThanOrEqual(WAIT_MS);
  });

  it("three waits end in one failed job with three starts: maxStartedAttempts never cuts it short", async () => {
    state.failures = 3;
    const job = definition();
    await (await startDriver(job)).enqueue(job, {}, {});
    await settled("failed");
    const [failed] = await state.inspect.getFailed();
    expect(failed).toMatchObject({ attemptsMade: 3, attemptsStarted: 3, failedReason: "asked again too soon" });
    expect(starts[2]!.at - starts[0]!.at).toBeGreaterThanOrEqual(2 * WAIT_MS);
  });

  it("[guard] an older worker on the same queue runs the job on its own backoff, never `Unknown backoff strategy`", async () => {
    const job = definition();
    const producer = createBullMqJobDriver({ redisUrl: REDIS_URL, prefix: PREFIX, logger: silent });
    drivers.push(producer);
    // An older release's worker: BullMQ's own, with no knowledge of `retryAfterMs`.
    const older = new Worker(state.queue, (run) => job.handle(run.data as never, { runId: "r", attempt: run.attemptsMade + 1, maxAttempts: 3, logger: silent }), {
      connection,
      prefix: PREFIX,
    });
    older.on("error", () => undefined);
    plainWorkers.push(older);
    await producer.enqueue(job, {}, {});
    await settled("completed");
    expect(starts.map((start) => start.attempt)).toEqual([1, 2]);
    expect(starts[1]!.at - starts[0]!.at).toBeLessThan(WAIT_MS);
  });
});
