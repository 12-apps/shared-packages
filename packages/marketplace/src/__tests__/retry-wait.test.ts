import { describe, expect, it } from "vitest";

import type { EngineContext } from "../core/ports";
import { SWEPT_JOBS, waitThatFits, type SweptJobTiming } from "../core/retry-wait";
import { createIfoodAdapter } from "../ifood";
import { IFOOD_ADAPTER_COPY_EN_US } from "../ifood/en-US";
import { TENANT, createHarness, deliverIfood, ifoodPlaced } from "./harness";

/**
 * The edges of the one fit rule (FUT-7876). What each job does with it is in
 * `retry-after.test.ts`.
 */

const SECOND = 1000;
const NOW = new Date("2026-12-22T12:00:00Z");
const ctx = { ports: { clock: { now: () => NOW } } } as unknown as EngineContext;

const fits = (job: SweptJobTiming, waitMs: number, ageMs: number | null, attempt = 1, maxAttempts = 3) =>
  waitThatFits(ctx, waitMs, { job, askedAt: ageMs === null ? null : new Date(NOW.getTime() - ageMs) }, { attempt, maxAttempts });

describe("the wait that fits the sweep", () => {
  it("has to end before the sweep's age, not at it", () => {
    // Attempt 2 of 3: no backoff is left to come after the wait.
    expect(fits(SWEPT_JOBS.fetchOrder, 30 * SECOND, 90 * SECOND, 2)).toBeUndefined();
    expect(fits(SWEPT_JOBS.fetchOrder, 30 * SECOND, 90 * SECOND - 1, 2)).toBe(30 * SECOND);
  });

  it.each([
    ["fetchOrder", 10 * SECOND],
    ["outbound", 60 * SECOND],
    ["catalogue", 20 * SECOND],
    ["availability", 20 * SECOND],
    ["disputeAnswer", 20 * SECOND],
  ] as const)("%s: a wait after attempt 1 leaves room for the second backoff", (name, secondBackoffMs) => {
    const job = SWEPT_JOBS[name];
    const lastFit = job.sweepAgeMs - 30 * SECOND - secondBackoffMs;
    expect(fits(job, 30 * SECOND, lastFit)).toBeUndefined();
    expect(fits(job, 30 * SECOND, lastFit - 1)).toBe(30 * SECOND);
  });

  it("adds up every backoff to come: 10 s, 20 s and 40 s after attempt 1 of 5", () => {
    const job = { backoffMs: 5 * SECOND, sweepAgeMs: 100 * SECOND };
    expect(fits(job, 30 * SECOND, 0, 1, 5)).toBeUndefined();
    expect(fits({ ...job, sweepAgeMs: 100 * SECOND + 1 }, 30 * SECOND, 0, 1, 5)).toBe(30 * SECOND);
  });

  it("does not exist for a row with no date: the sweep may queue it at any pass", () => {
    expect(fits(SWEPT_JOBS.outbound, SECOND, null)).toBeUndefined();
  });
});

describe("a step told before its own (READY before DISPATCHED)", () => {
  it.each([
    ["8 minutes ago: the wait fits", 8 * 60, 30 * SECOND],
    ["9 minutes ago: it does not", 9 * 60, undefined],
  ])("is judged by the claim the sweep reaches first, made %s", async (_, ageS, expected) => {
    const informStatus = async () => ({ kind: "retry", reason: "429", retryAfterMs: 30 * SECOND }) as const;
    const h = createHarness({ adapters: [{ ...createIfoodAdapter({ copy: IFOOD_ADAPTER_COPY_EN_US }), informStatus }], statusHolds: () => true });
    await h.connect();
    const outcome = await deliverIfood(h, ifoodPlaced("ext-1"));
    if (outcome.kind !== "ingested") throw new Error(outcome.kind);
    const { orderId } = outcome;
    await h.engine.decide({ clientId: TENANT, orderId, decision: "ACCEPT" });
    h.patchAcceptance(orderId, { deliveredBy: "MERCHANT", confirmedAt: h.clock.at });
    await h.seedStatus({ orderId, step: "DISPATCHED", source: "STORE", state: "SENDING", claimKey: "k1", ageMs: ageS * SECOND });

    const failure = await h.engine
      .runOutbound({ clientId: TENANT, orderId, action: "status", step: "DISPATCHED", claimKey: "k1" }, { attempt: 1, maxAttempts: 3 })
      .then(() => null, (error: unknown) => error);
    expect(failure).toMatchObject({ message: expect.stringContaining("status READY") });
    expect((failure as { retryAfterMs?: number }).retryAfterMs).toBe(expected);
  });
});
