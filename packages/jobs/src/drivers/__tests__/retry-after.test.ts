import { Job, UnrecoverableError, type JobsOptions, type MinimalQueue } from "bullmq";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { clearJobs, defineJob } from "../../core/registry";
import type { AnyJobDefinition, JobDefinition, JobFailedEvent, JobLogger } from "../../core/types";
import { createBullMqJobDriver } from "../bullmq";

/* eslint-disable test-flakiness/no-test-isolation --
   the rule reads the `log` each case gets back from its own `failing()` call as state shared between cases; it is built inside that call. */

/**
 * FUT-7876: a handler that throws an error carrying `retryAfterMs` has its next
 * attempt wait that long, when it is longer than the job's own backoff.
 *
 * No Redis here. `Worker` and `Queue` are stand-ins that keep what the driver
 * handed them; the `Job` is BullMQ's own, and so is the delay each case reads:
 * `Job.shouldRetryJob`, the call `Job.moveToFailed` takes its delay from. What
 * Redis then does with that delay is `retry-after.redis.test.ts`.
 *
 * [guard] marks a case that already held before FUT-7876.
 */

type Processor = (job: Job) => Promise<unknown>;
type FailedListener = (job: Job | undefined, error: Error) => void;

const bull = vi.hoisted(() => ({
  processor: undefined as unknown,
  workerOptions: {} as Record<string, unknown>,
  failed: [] as unknown[],
  added: [] as unknown[],
}));

vi.mock("bullmq", async (importOriginal) => {
  const actual = await importOriginal<typeof import("bullmq")>();
  class Worker {
    constructor(_name: string, processor: unknown, options: Record<string, unknown>) {
      bull.processor = processor;
      bull.workerOptions = options;
    }
    on(event: string, listener: unknown): this {
      if (event === "failed") bull.failed.push(listener);
      return this;
    }
    close = () => Promise.resolve();
  }
  class Queue {
    client = Promise.resolve({});
    on(): this {
      return this;
    }
    add = (_name: string, _data: unknown, options: unknown) => {
      bull.added.push(options);
      return Promise.resolve({});
    };
    getJobSchedulers = () => Promise.resolve([]);
    close = () => Promise.resolve();
  }
  return { ...actual, Worker, Queue };
});

const NAME = "acme.send";
const SECOND = 1_000;
const CAP_MS = 120 * SECOND;
/** 5 s, then 10 s. */
const OWN_BACKOFF = { type: "exponential", delayMs: 5 * SECOND } as const;

/** Waits that say nothing: each one leaves the job on its own backoff. */
const INVALID: readonly [string, unknown][] = [
  ["missing", undefined],
  ["zero", 0],
  ["negative", -30 * SECOND],
  ["NaN", Number.NaN],
  ["infinite", Number.POSITIVE_INFINITY],
  ["null", null],
  ["a string", "30000"],
];

const waitError = (retryAfterMs: unknown): Error => Object.assign(new Error("asked again too soon"), { retryAfterMs });

function recordingLogger() {
  const lines: { level: "info" | "warn" | "error"; message: string }[] = [];
  const at = (level: "info" | "warn" | "error") => (message: string) => {
    lines.push({ level, message });
  };
  const logger: JobLogger = { info: at("info"), warn: at("warn"), error: at("error") };
  return { logger, of: (level: string) => lines.filter((line) => line.level === level).map((line) => line.message) };
}

/** A driver whose one job always throws `error`, and what it does with one failed attempt. */
async function failing(error: unknown, definition: Partial<JobDefinition<unknown>> = {}) {
  const log = recordingLogger();
  const failures: JobFailedEvent[] = [];
  const registered = defineJob({ name: NAME, attempts: 3, backoff: OWN_BACKOFF, handle: () => Promise.reject(error), ...definition });
  const job = registered.definition as unknown as AnyJobDefinition;
  const driver = createBullMqJobDriver({
    redisUrl: "redis://127.0.0.1:6379",
    logger: log.logger,
    events: { onJobFailed: (event) => void failures.push(event) },
  });
  await driver.start([job]);
  await driver.enqueue(job, {}, { dedupeKey: "k1" });
  const enqueuedOptions = bull.added.at(-1) as JobsOptions;

  /** Run attempt `attempt` as a worker does: process, ask BullMQ for the delay, count it, report it. */
  async function attempt(number: number): Promise<{ retried: boolean; delayMs: number; thrown: Error }> {
    const queue = { name: "default", opts: bull.workerOptions, keys: {}, toKey: (id: string) => id, qualifiedName: "bull:default" };
    // The options as Redis hands them back to a worker: a fresh copy of what was enqueued.
    const run = new Job(queue as unknown as MinimalQueue, NAME, {}, structuredClone(enqueuedOptions), "7");
    run.attemptsMade = number - 1;
    const thrown = await (bull.processor as Processor)(run).then(
      () => {
        throw new Error("the handler did not fail");
      },
      (reason: Error) => reason,
    );
    const asked = run as unknown as { shouldRetryJob(reason: Error): Promise<[boolean, number]> };
    const [retried, delayMs] = await asked.shouldRetryJob(thrown);
    run.attemptsMade += 1;
    for (const listener of bull.failed) (listener as FailedListener)(run, thrown);
    return { retried, delayMs, thrown };
  }
  return { attempt, log, failures, enqueuedOptions };
}

beforeEach(() => {
  clearJobs();
  bull.failed.length = 0;
  bull.added.length = 0;
});
afterEach(() => clearJobs());

describe("the next attempt's wait", () => {
  it("is retryAfterMs when that is longer than the job's own backoff", async () => {
    const { attempt } = await failing(waitError(30 * SECOND));
    expect(await attempt(1)).toMatchObject({ retried: true, delayMs: 30 * SECOND });
  });

  it("is judged against THIS attempt's backoff: 7 s beats the first's 5 s", async () => {
    const { attempt } = await failing(waitError(7 * SECOND));
    expect((await attempt(1)).delayMs).toBe(7 * SECOND);
  });

  it("[guard] is the job's own backoff when that is longer: 7 s loses to the second's 10 s", async () => {
    const { attempt } = await failing(waitError(7 * SECOND));
    expect((await attempt(2)).delayMs).toBe(10 * SECOND);
  });

  it("is honoured at the cap, 2 minutes", async () => {
    const { attempt } = await failing(waitError(CAP_MS));
    expect((await attempt(1)).delayMs).toBe(CAP_MS);
  });

  it("[guard] is the job's own backoff over the cap: not the wait, and not the cap", async () => {
    const { attempt } = await failing(waitError(CAP_MS + 1));
    expect((await attempt(1)).delayMs).toBe(5 * SECOND);
  });

  it.each(INVALID)("[guard] is the job's own backoff when retryAfterMs is %s", async (_what, value) => {
    const { attempt } = await failing(waitError(value));
    expect(await attempt(1)).toMatchObject({ retried: true, delayMs: 5 * SECOND });
  });


  it("applies to a fixed backoff", async () => {
    const { attempt } = await failing(waitError(30 * SECOND), { backoff: { type: "fixed", delayMs: SECOND } });
    expect((await attempt(1)).delayMs).toBe(30 * SECOND);
  });

  it("applies to a job that states no backoff", async () => {
    const { attempt } = await failing(waitError(30 * SECOND), { backoff: undefined });
    expect((await attempt(1)).delayMs).toBe(30 * SECOND);
  });
});

describe("what the wait does not change", () => {
  it("[guard] the last attempt fails for good: no wait buys a fourth", async () => {
    const { attempt, failures } = await failing(waitError(30 * SECOND));
    expect(await attempt(3)).toMatchObject({ retried: false, delayMs: 0 });
    expect(failures).toEqual([expect.objectContaining({ attempt: 3, maxAttempts: 3, terminal: true })]);
  });

  it("[guard] an unrecoverable failure is never retried, whatever it carries", async () => {
    const { attempt } = await failing(Object.assign(new UnrecoverableError("gone"), { retryAfterMs: 30 * SECOND }));
    expect((await attempt(1)).retried).toBe(false);
  });

  it("[guard] the handler's own error reaches BullMQ, not a DelayedError", async () => {
    const error = waitError(30 * SECOND);
    const { attempt } = await failing(error);
    expect((await attempt(1)).thrown).toBe(error);
  });

  it("[guard] nothing new is enqueued, so an older worker reads the job: a built-in backoff, no other type", async () => {
    const { enqueuedOptions } = await failing(waitError(30 * SECOND));
    expect(enqueuedOptions).toMatchObject({ attempts: 3, backoff: { type: "exponential", delay: 5 * SECOND }, deduplication: { id: "k1" } });
  });
});

describe("what a wait reports", () => {
  it("is one info line naming the wait, and no error line", async () => {
    const { attempt, log } = await failing(waitError(30 * SECOND));
    await attempt(1);
    expect(log.of("error")).toEqual([]);
    const lines = log.of("info").filter((line) => line.includes(NAME));
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatch(/\b(30 ?s|30000 ?ms)\b/);
  });

  it("[guard] still tells the host the attempt failed, as not terminal", async () => {
    const { attempt, failures } = await failing(waitError(30 * SECOND));
    await attempt(1);
    expect(failures).toEqual([expect.objectContaining({ name: NAME, attempt: 1, maxAttempts: 3, terminal: false })]);
  });

  it.each([
    ["over the cap", 1, CAP_MS + 1],
    ["shorter than the backoff", 1, SECOND],
    ["on the last attempt", 3, 30 * SECOND],
  ])("[guard] a wait %s is an ordinary failure: today's error line", async (_what, number, retryAfterMs) => {
    const { attempt, log } = await failing(waitError(retryAfterMs));
    await attempt(number);
    expect(log.of("error")).toEqual([expect.stringContaining(`job "${NAME}" failed (run 7, attempt ${number}/3`)]);
  });
});
