import { describe, expect, it } from "vitest";

import type { StatusStep } from "../../core/adapter";
import { OUTBOUND_STALE_MS } from "../../core/outbound-sweep";
import type { OutboundJobPayload } from "../../core/outbound-queue";
import { TENANT, type Harness } from "../../__tests__/harness";
import { drainQueue } from "../../__tests__/waiting-queue";
import { EXPIRED, answer, tokenAnswer } from "./open-platform";
import { LAST, MINUTE, accepted, event, food, runConfirm, runStep, steps, wait } from "./order-calls";

/* eslint-disable test-flakiness/no-test-isolation --
   Every case builds its OWN harness and its own 99Food inside the case: the
   rule reads a call on either as a write to shared state. */

/**
 * A step told while the confirm still waits for a token (FUT-7708, N5): the
 * confirm can wait two minutes at a time, longer than the step's own three
 * attempts, so the step is held and told once the confirm goes through.
 */

const SECOND = 1_000;
const TOKEN = tokenAnswer("token-new", Date.parse("2030-01-01T00:00:00.000Z"));
const LIMITED = answer(10005, "Rate limit");

/** 99Food whose token refresh fails twice, at 0 s and at 120 s: the confirm goes through at 240 s. */
const slow = () => food({ get: [EXPIRED, EXPIRED, TOKEN], refresh: [LIMITED, LIMITED] });
/** 99Food that never gives a token. */
const never = () => food({ get: [EXPIRED], refresh: [LIMITED] });

/** The confirm queued by the accept, and the steps the store tells, each `[step, seconds after the accept]`. */
async function told(h: Harness, orderId: string, moves: readonly (readonly [StatusStep, number])[]) {
  const start = h.clock.at.getTime();
  const jobs: { payload: OutboundJobPayload; atMs: number }[] = [{ payload: { clientId: TENANT, orderId, action: "confirm" }, atMs: 0 }];
  for (const [step, seconds] of moves) {
    const atMs = seconds * SECOND;
    await h.engine.informStatus({ clientId: TENANT, orderId, step, at: new Date(start + atMs) });
    jobs.push({ payload: h.queued.at(-1)!.payload as OutboundJobPayload, atMs });
  }
  return drain(h, jobs);
}

/** Run these jobs, and every one the engine queues meanwhile. */
async function drain(h: Harness, jobs: readonly { payload: OutboundJobPayload; atMs: number }[]) {
  const start = h.clock.at.getTime();
  const seen = new Set(h.queued);
  const runs = await drainQueue(
    {
      backoffMs: 30 * SECOND,
      run: (payload, attempt) => h.engine.runOutbound(payload, attempt),
      at: (ms) => h.setNow(new Date(start + ms)),
      taken: () => {
        const fresh = h.queued.filter((job) => job.name === "marketplace.outbound" && !seen.has(job));
        fresh.forEach((job) => seen.add(job));
        return fresh.map((job) => job.payload as OutboundJobPayload);
      },
    },
    jobs,
  );
  return runs.map(([ms, payload, outcome]) => `${ms / SECOND} ${payload.step ?? payload.action} ${outcome === "retry" ? outcome : outcome.kind}`);
}

/** Let `ms` pass over the step rows. */
function age(h: Harness, ms: number) {
  // The in-memory table stamps no `updatedAt`: every row was last written now.
  for (const row of h.memory.tables.marketplaceStatusUpdate.rows) row.updatedAt = h.clock.at;
  wait(h, ms);
}

/** One pass of the outbound sweep `ms` from now, over rows as old as that, and everything it queued. */
async function sweep(h: Harness, ms = OUTBOUND_STALE_MS + SECOND) {
  age(h, ms);
  const seen = h.queued.length;
  await h.engine.sweepOutbound(h.clock.at);
  const jobs = h.queued.slice(seen).filter((job) => job.name === "marketplace.outbound");
  return drain(h, jobs.map((job) => ({ payload: job.payload as OutboundJobPayload, atMs: 0 })));
}

/** An order 99Food delivers, its confirm owed, whose READY ran out of attempts and is held. */
async function holding(http = food()) {
  const seat = await accepted(http, "platform");
  const outcome = await runStep(seat.h, seat.orderId, "READY", LAST);
  if (outcome.kind !== "skipped" || steps(seat.h).join() !== "READY SENDING") throw new Error("READY is not held");
  return { ...seat, http };
}

describe("a step told while the confirm waits for a token", () => {
  it("[N5] the confirm waits 2 minutes twice, READY told 10 s after the accept, 99Food delivers: ready is sent once, after the confirm", async () => {
    const http = slow();
    const { h, orderId } = await accepted(http, "platform");

    const runs = await told(h, orderId, [["READY", 10]]);

    expect(runs).toEqual(["0 confirm retry", "10 READY retry", "40 READY retry", "100 READY skipped", "120 confirm retry", "240 confirm done", "240 READY done"]);
    expect(http.calls()).toEqual(["confirm", "ready"]);
    expect(steps(h)).toEqual(["READY SENT"]);
    expect(await sweep(h)).toEqual([]);
  });

  it("[N5] the store delivers and tells both steps: ready, then delivered, once each", async () => {
    const http = slow();
    const { h, orderId } = await accepted(http, "store");

    await told(h, orderId, [["READY", 10], ["HANDED_OVER", 20]]);

    expect(http.calls()).toEqual(["confirm", "ready", "delivered"]);
    expect(steps(h).sort()).toEqual(["HANDED_OVER SENT", "READY SENT"]);
  });

  it("[N5] the hand-over is released before the ready: ready still goes first", async () => {
    const http = slow();
    const { h, orderId } = await accepted(http, "store");

    await told(h, orderId, [["HANDED_OVER", 10], ["READY", 20]]);

    expect(http.calls()).toEqual(["confirm", "ready", "delivered"]);
  });

  it("[N5] the same step told twice is sent once", async () => {
    const http = slow();
    const { h, orderId } = await accepted(http, "platform");

    await told(h, orderId, [["READY", 10], ["READY", 60]]);

    expect(http.calls()).toEqual(["confirm", "ready"]);
  });

  it("[N5] [guard] a confirm that is only a little late: the step goes on its own next run, held by nobody", async () => {
    const http = food({ confirm: [new Error("timeout"), answer(0, "ok", "true")] });
    const { h, orderId } = await accepted(http, "platform");

    const runs = await told(h, orderId, [["READY", 10]]);

    expect(runs).toEqual(["0 confirm retry", "10 READY retry", "30 confirm done", "40 READY done"]);
    expect(http.calls()).toEqual(["confirm", "confirm", "ready"]);
  });

  it("[N5] a confirm that finally fails: the step stays skipped, says why, and leaves no row", async () => {
    const http = never();
    const { h, orderId } = await accepted(http, "platform");

    const runs = await told(h, orderId, [["READY", 10]]);

    expect(runs).toEqual(["0 confirm retry", "10 READY retry", "40 READY retry", "100 READY skipped", "120 confirm retry", "240 confirm failed"]);
    expect(http.calls()).toEqual([]);
    expect(steps(h)).toEqual([]);
    expect(h.logged).toContainEqual({
      level: "info",
      message: expect.stringMatching(new RegExp(`READY for order ${orderId} not sent: .*never took`)) as string,
    });
  });
});

describe("a held step", () => {
  it("[N5] the confirm stamped while the step was being held: it is told all the same", async () => {
    const http = food();
    const { h, orderId } = await accepted(http, "platform");
    const table = h.memory.tables.marketplaceStatusUpdate;
    const insert = table.create.bind(table);
    table.create = async (args: unknown) => {
      h.patchAcceptance(orderId, { confirmedAt: h.clock.at });
      return insert(args);
    };

    expect(await drain(h, [{ payload: { clientId: TENANT, orderId, action: "status", step: "READY", claimKey: "k1" }, atMs: 0 }])).toEqual([
      "0 READY retry",
      "30 READY retry",
      "90 READY skipped",
      "90 READY done",
    ]);
    expect(http.calls()).toEqual(["ready"]);
  });

  it("[N5] the store cancels before the confirm: nothing is told, and the sweep lets the step go once the order ended", async () => {
    const { h, orderId, http } = await holding();
    h.patchAcceptance(orderId, { cancellationStatus: "REQUESTED", cancellationRequestedAt: h.clock.at });
    await runConfirm(h, orderId);
    expect(steps(h)).toEqual(["READY SENDING"]);

    h.patchAcceptance(orderId, { cancellationStatus: "CONFIRMED", status: "REJECTED" });

    expect(await sweep(h)).toEqual([]);
    expect(steps(h)).toEqual([]);
    expect(http.calls()).toEqual([]);
  });

  it("[N5] 99Food finishes the order while the hand-over is held: the event is followed, and nothing is told after the confirm", async () => {
    const http = food();
    const { h, orderId } = await accepted(http, "store");
    await runStep(h, orderId, "READY", LAST);
    await runStep(h, orderId, "HANDED_OVER", LAST);

    expect(await event(h, "orderFinish")).toEqual({ kind: "moved", orderId, lifecycle: "CONCLUDED" });

    expect(h.lifecycleCalls).toHaveLength(1);
    expect(steps(h)).toEqual(["CONCLUDED NOTED"]);
    await runConfirm(h, orderId);
    expect(await sweep(h)).toEqual([]);
    expect(http.calls()).toEqual(["confirm"]);
  });

  it("[N5] the store cancels while the confirm is in flight, and 99Food refuses the cancellation: the step is told then", async () => {
    const { h, orderId, http } = await holding();
    // Asked right before the sweep, so the request itself is not owed again yet.
    const cancellationRequestedAt = new Date(h.clock.at.getTime() + OUTBOUND_STALE_MS);
    h.patchAcceptance(orderId, { confirmedAt: h.clock.at, cancellationStatus: "REQUESTED", cancellationRequestedAt });
    expect(await sweep(h)).toEqual([]);
    expect(steps(h)).toEqual(["READY SENDING"]);
    expect(http.calls()).toEqual([]);

    h.patchAcceptance(orderId, { cancellationStatus: "FAILED" });

    expect(await sweep(h)).toEqual(["0 READY done"]);
    expect(http.calls()).toEqual(["ready"]);
  });

  it("[N5] a confirm whose last run threw is stamped failed and settles nothing: the sweep lets the step go", async () => {
    const { h, orderId, http } = await holding();
    h.patchAcceptance(orderId, { confirmFailedAt: h.clock.at });

    expect(await sweep(h)).toEqual([]);
    expect(steps(h)).toEqual([]);
    expect(http.calls()).toEqual([]);
  });

  it("[N5] two sweeps release it at the same moment: one job is queued", async () => {
    const { h, orderId } = await holding();
    h.patchAcceptance(orderId, { confirmedAt: h.clock.at });
    const from = h.enqueued.length;
    age(h, OUTBOUND_STALE_MS + SECOND);

    await Promise.all([h.engine.sweepOutbound(h.clock.at), h.engine.sweepOutbound(h.clock.at)]);

    expect(h.enqueued.slice(from)).toHaveLength(1);
  });

  it("[N5] the store cancels just after the confirm: the released step is not told and leaves no row", async () => {
    const { h, orderId, http } = await holding();
    await runConfirm(h, orderId);
    h.patchAcceptance(orderId, { cancellationStatus: "PENDING", cancellationRequestedAt: h.clock.at });

    const released = h.queued.filter((job) => (job.payload as OutboundJobPayload).action === "status");
    expect(await drain(h, released.map((job) => ({ payload: job.payload as OutboundJobPayload, atMs: 0 })))).toEqual(["0 READY skipped"]);
    expect(http.calls()).toEqual(["confirm"]);
    expect(steps(h)).toEqual([]);
  });

  it("[N5] the sweep leaves it held while the confirm is owed, and sends it with the confirm it queues again", async () => {
    const { h, http } = await holding();

    expect(await sweep(h, MINUTE)).toEqual([]);
    expect(steps(h)).toEqual(["READY SENDING"]);
    expect(await sweep(h)).toEqual(["0 confirm done", "0 READY done"]);
    expect(http.calls()).toEqual(["confirm", "ready"]);
  });

  it("[N5] a process that died right after the confirm's stamp: the sweep sends it, once", async () => {
    const { h, orderId, http } = await holding();
    const [held] = h.memory.tables.marketplaceStatusUpdate.rows;
    h.patchAcceptance(orderId, { confirmedAt: h.clock.at });
    expect(held?.claimKey).toBe("held:k1");

    expect(await sweep(h)).toEqual(["0 READY done"]);
    expect(await sweep(h)).toEqual([]);
    expect(http.calls()).toEqual(["ready"]);
  });
});
