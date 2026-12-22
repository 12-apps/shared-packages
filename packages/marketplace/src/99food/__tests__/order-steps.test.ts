import { describe, expect, it } from "vitest";

import type { StatusStep } from "../../core/adapter";
import { OUTBOUND_GIVE_UP_MS, OUTBOUND_STALE_MS } from "../../core/outbound-sweep";
import type { OutboundJobPayload } from "../../core/outbound-queue";
import { TENANT } from "../../__tests__/harness";
import { BAD_SECRET, EXPIRED, NOT_AUTHORIZED, answer } from "./open-platform";
import {
  DONE,
  FIRST,
  LAST,
  P,
  accepted,
  confirmed,
  ended,
  event,
  food,
  mount,
  refusing,
  runCancel,
  runConfirm,
  runStep,
  steps,
  wait,
  type Kind,
} from "./order-calls";
import { ORDER_ID } from "./order-bodies";

/* eslint-disable test-flakiness/no-test-isolation --
   Every case builds its OWN harness inside the case: the rule reads a call on
   that local as a write to shared state. */

/**
 * The steps of an order on 99Food, every errno, and the sweep (FUT-7708).
 * Page 2273's three flows: store delivery `confirm > ready > delivered`,
 * platform delivery `confirm > ready` ("Stop there"), pickup
 * `confirm > ready > finish`; "You cannot skip steps." `[guard]` marks a rule
 * the engine already kept before the adapter moved to these calls.
 *
 * No real answer of these calls was ever recorded: the answers are the docs' examples.
 */

describe("which call each step makes", () => {
  it.each<[Kind, StatusStep, string[]]>([
    ["store", "READY", ["ready"]],
    ["store", "HANDED_OVER", ["ready", "delivered"]],
    ["platform", "READY", ["ready"]],
    ["pickup", "READY", ["ready"]],
    ["pickup", "HANDED_OVER", ["ready", "finish"]],
  ])("[S1] %s, %s: %j", async (kind, step, calls) => {
    const http = food();
    const { h, orderId } = await confirmed(http, kind);

    expect(await ended(runStep(h, orderId, step))).toBe("done");

    expect(http.calls()).toEqual(calls);
    expect(http.bodies("ready")[0]).toContain(`"order_id":${ORDER_ID}`);
  });

  it.each<[string, Kind, StatusStep]>([
    ["[guard] ", "platform", "HANDED_OVER"],
    ["[guard] ", "platform", "DISPATCHED"],
    ["", "store", "DISPATCHED"],
    ["[guard] ", "pickup", "DISPATCHED"],
  ])("[S2] %s%s, %s: no call and no row", async (_guard, kind, step) => {
    const http = food();
    const { h, orderId } = await confirmed(http, kind);

    expect(await ended(runStep(h, orderId, step))).toBe("skipped");

    expect(http.calls()).toEqual([]);
    expect(steps(h)).toEqual([]);
  });

  it.each<[Kind, string[]]>([
    ["store", ["confirm", "ready", "delivered"]],
    ["platform", ["confirm", "ready"]],
    ["pickup", ["confirm", "ready", "finish"]],
  ])("[S3] a whole %s order makes the homologation's calls, in order", async (kind, calls) => {
    const http = food();
    const { h, orderId } = await accepted(http, kind);

    await ended(runConfirm(h, orderId));
    for (const step of ["READY", "DISPATCHED", "HANDED_OVER"] as const) await ended(runStep(h, orderId, step));

    expect(http.calls()).toEqual(calls);
  });
});

describe("the order of the steps", () => {
  it("[S4] a step waits for the confirm: retried, nothing sent", async () => {
    const http = food();
    const { h, orderId } = await accepted(http);

    expect(await ended(runStep(h, orderId, "READY"))).toBe("retry");
    expect(http.calls()).toEqual([]);
    expect(steps(h)).toEqual([]);
  });

  it("[S5] an order 99Food never let us confirm gets no step", async () => {
    const http = food();
    const { h, orderId } = await accepted(http);
    h.patchAcceptance(orderId, { confirmFailedAt: h.clock.at });

    expect(await ended(runStep(h, orderId, "READY"))).toBe("skipped");
    expect(http.calls()).toEqual([]);
  });

  it("[S6] delivered is not sent while its own ready is still refused by the network", async () => {
    const http = food({ ready: [{ status: 503, body: "busy" }, DONE.ready] });
    const { h, orderId } = await confirmed(http);

    expect(await ended(runStep(h, orderId, "HANDED_OVER"))).toBe("retry");
    expect(http.calls()).toEqual(["ready"]);

    expect(await ended(runStep(h, orderId, "HANDED_OVER", { attempt: 2, maxAttempts: 3 }))).toBe("done");
    expect(http.calls()).toEqual(["ready", "ready", "delivered"]);
    expect(steps(h).sort()).toEqual(["HANDED_OVER SENT", "READY SENT"]);
  });

  it("[S7] finish waits for a ready another run is still sending", async () => {
    const http = food();
    const { h, orderId } = await confirmed(http, "pickup");
    await h.seedStatus({ orderId, step: "READY", source: "STORE", state: "SENDING", provider: P, claimKey: "other" });

    expect(await ended(runStep(h, orderId, "HANDED_OVER"))).toBe("retry");
    expect(http.calls()).toEqual([]);
  });

  it("[S8] a repeated step is sent once, and a ready after delivered is not sent again", async () => {
    const http = food();
    const { h, orderId } = await confirmed(http);

    await ended(runStep(h, orderId, "HANDED_OVER"));
    expect(await ended(runStep(h, orderId, "HANDED_OVER", FIRST, "k2"))).toBe("skipped");
    expect(await ended(runStep(h, orderId, "READY", FIRST, "k3"))).toBe("skipped");
    expect(http.calls()).toEqual(["ready", "delivered"]);
  });

  it("[S9] [guard] once 99Food finished the order, no step goes out", async () => {
    const http = food();
    const { h, orderId } = await confirmed(http);
    await event(h, "orderFinish");

    expect(await ended(runStep(h, orderId, "HANDED_OVER"))).toBe("skipped");
    expect(http.calls()).toEqual([]);
    expect(steps(h)).toEqual(["CONCLUDED NOTED"]);
  });

  it("[S10] a step 99Food refuses (12010) is final and leaves the order alone", async () => {
    const http = food({ ready: [answer(12010, "Order status does not allow this operation.")] });
    const { h, orderId } = await confirmed(http);

    expect(await ended(runStep(h, orderId, "READY"))).toBe("failed");
    expect(steps(h)).toEqual(["READY FAILED"]);
    expect(h.acceptance(orderId)?.status).toBe("ACCEPTED");
    expect(http.calls()).toEqual(["ready"]);
  });
});

/** An answer, what one attempt of it ends as, and whose no it is on a cancel. */
type Judged = [name: string, response: ReturnType<typeof answer>, first: "failed" | "retry", cancel: "REFUSED" | "UNREACHABLE"];
const JUDGED: Judged[] = [
  ["12004 order not found", answer(12004, "Order not found"), "failed", "REFUSED"],
  ["12010 the order's status does not allow it", answer(12010, "Order status does not allow this operation."), "failed", "REFUSED"],
  ["another 12xxx, of the order family", answer(12099, "Order cannot be changed"), "failed", "REFUSED"],
  ["10101 store not authorized", NOT_AUTHORIZED, "failed", "UNREACHABLE"],
  ["14105 app configuration", answer(14105, "Application does not exist"), "failed", "UNREACHABLE"],
  ["14106 app configuration", BAD_SECRET, "failed", "UNREACHABLE"],
  ["10002 parameter error", answer(10002, "Parameter error"), "failed", "UNREACHABLE"],
  ["10050 no permission for this interface", answer(10050, "No permission"), "failed", "UNREACHABLE"],
  ["12005 no permission for this order", answer(12005, "No permission for this order"), "failed", "UNREACHABLE"],
  ["12007 the transaction service failed", answer(12007, "Failed to confirm the order"), "retry", "UNREACHABLE"],
  ["10001 system error", answer(10001, "System error"), "retry", "UNREACHABLE"],
  ["10005 rate limit", answer(10005, "Rate limit"), "retry", "UNREACHABLE"],
  ["11053 store details failed", answer(11053, "Failed to get store details"), "retry", "UNREACHABLE"],
  ["14103", answer(14103, "try again"), "retry", "UNREACHABLE"],
  ["10100", answer(10100, "try again"), "retry", "UNREACHABLE"],
  ["10103", answer(10103, "try again"), "retry", "UNREACHABLE"],
  ["an errno nobody listed", answer(77777, "?"), "retry", "UNREACHABLE"],
  ["HTTP 429", { status: 429, body: "slow down" }, "retry", "UNREACHABLE"],
  ["HTTP 503", { status: 503, body: "busy" }, "retry", "UNREACHABLE"],
  ["a body that is not JSON", { status: 200, body: "<html>" }, "retry", "UNREACHABLE"],
  ["a body with no errno", { status: 200, body: "{}" }, "retry", "UNREACHABLE"],
  ["10102 twice in one run", EXPIRED, "retry", "UNREACHABLE"],
];

describe("every answer has an end", () => {
  it.each(JUDGED)("[E1] confirm: %s", async (_name, response, first) => {
    const http = food({ confirm: [response] });
    const { h, orderId } = await accepted(http);

    expect(await ended(runConfirm(h, orderId))).toBe(first);
    expect(http.bodies("confirm").length).toBeGreaterThan(0);
    expect(h.acceptance(orderId)?.confirmFailedAt).toEqual(first === "failed" ? h.clock.at : null);

    expect(await ended(runConfirm(h, orderId, LAST))).toBe(first === "failed" ? "skipped" : "failed");
    expect(h.acceptance(orderId)).toMatchObject({ confirmedAt: null, confirmFailedAt: h.clock.at });
  });

  it.each(JUDGED)("[E2] cancel: %s", async (_name, response, first, reason) => {
    const http = food({ cancel: [response] });
    const { h, orderId } = await refusing(http);

    expect(await ended(runCancel(h, orderId))).toBe(first);
    expect(http.bodies("cancel").length).toBeGreaterThan(0);
    await ended(runCancel(h, orderId, LAST));

    expect(h.acceptance(orderId)).toMatchObject({ cancellationStatus: "FAILED", cancellationFailureReason: reason });
    expect(h.cancellationFailed).toEqual([{ orderId, reason }]);
  });

  it.each(JUDGED)("[E3] ready: %s", async (_name, response, first) => {
    const http = food({ ready: [response] });
    const { h, orderId } = await confirmed(http);

    expect(await ended(runStep(h, orderId, "READY"))).toBe(first);
    expect(http.bodies("ready").length).toBeGreaterThan(0);
    await ended(runStep(h, orderId, "READY", LAST));

    expect(steps(h)).toEqual(["READY FAILED"]);
  });

  it("[E4] a 10101 marks the store's connection as refused, so the store is asked to connect again", async () => {
    const { h, orderId } = await accepted(food({ confirm: [NOT_AUTHORIZED] }));
    const before = { ...h.memory.tables.marketplaceIntegration.rows[0] };
    await ended(runConfirm(h, orderId));

    expect(h.memory.tables.marketplaceIntegration.rows[0]).not.toEqual(before);
  });
});

/** The outbound jobs the queue took since `from`. */
const jobsSince = (queued: { name: string; payload: unknown }[], from: number) =>
  queued.slice(from).filter((job) => job.name === "marketplace.outbound").map((job) => job.payload as OutboundJobPayload);

describe("the sweep", () => {
  it("[W1] a confirm the queue lost is re-queued once it is stale, and its 12010 ends it for good", async () => {
    const http = food({ confirm: [answer(12010, "Order status does not allow this operation.")] });
    const { h, orderId } = await accepted(http);
    const from = h.queued.length;
    expect((await h.engine.sweepOutbound()).requeued).toBe(0);
    wait(h, OUTBOUND_STALE_MS + 1);

    expect((await h.engine.sweepOutbound()).requeued).toBe(1);
    const [job] = jobsSince(h.queued, from);
    expect(job).toMatchObject({ orderId, action: "confirm" });
    expect(await ended(h.engine.runOutbound(job!, FIRST))).toBe("failed");

    expect((await h.engine.sweepOutbound()).requeued).toBe(0);
    expect(http.calls()).toEqual(["confirm"]);
  });

  it("[W2] a confirm 99Food accepted is never sent again, by any sweep", async () => {
    const http = food();
    const { h, orderId } = await accepted(http);
    await ended(runConfirm(h, orderId));
    const from = h.queued.length;
    wait(h, OUTBOUND_STALE_MS + 1);
    await h.engine.sweepOutbound();
    wait(h, OUTBOUND_STALE_MS + 1);
    await h.engine.sweepOutbound();

    expect(jobsSince(h.queued, from)).toEqual([]);
    expect(http.calls()).toEqual(["confirm"]);
  });

  it("[W3] [guard] a cancel the queue lost past its answer window is TIMEOUT, told once, and not sent", async () => {
    const http = food();
    const { h, orderId } = await confirmed(http);
    await h.engine.recordStoreCancellation({ clientId: TENANT, orderId });
    const from = h.queued.length;
    wait(h, OUTBOUND_STALE_MS + 1);

    expect((await h.engine.sweepOutbound()).timedOut).toBe(1);
    expect((await h.engine.sweepOutbound()).timedOut).toBe(0);
    expect(jobsSince(h.queued, from)).toEqual([]);
    expect(h.cancellationFailed).toEqual([{ orderId, reason: "TIMEOUT" }]);
    expect(http.calls()).toEqual([]);
  });

  it("[W4] a ready whose process died is sent again by the swept job, once", async () => {
    const http = food();
    const { h, orderId } = await confirmed(http, "platform");
    await h.seedStatus({ orderId, step: "READY", source: "STORE", state: "SENDING", provider: P, claimKey: "dead", ageMs: OUTBOUND_STALE_MS + 1 });
    const from = h.queued.length;

    expect((await h.engine.sweepOutbound()).requeued).toBe(1);
    const [job] = jobsSince(h.queued, from);
    expect(await ended(h.engine.runOutbound(job!, FIRST))).toBe("done");

    expect(await ended(h.engine.runOutbound(job!, FIRST))).toBe("skipped");
    expect(http.calls()).toEqual(["ready"]);
    expect(steps(h)).toEqual(["READY SENT"]);
  });

  it("[W5] [guard] past the give-up age nothing is re-queued: no row is retried for ever", async () => {
    const http = food();
    const { h } = await accepted(http);
    const from = h.queued.length;
    wait(h, OUTBOUND_GIVE_UP_MS + 1);
    await h.engine.sweepOutbound();

    expect(jobsSince(h.queued, from)).toEqual([]);
    expect(http.calls()).toEqual([]);
  });
});

describe("what the adapter declares", () => {
  it("[D1] an answer that is the outcome, the three calls' steps, and a confirm with no preparation time", () => {
    const { h } = mount();
    expect(h.engine.adapter(P)?.capabilities).toMatchObject({
      apiConfirm: true,
      apiCancel: true,
      cancelAfterAccept: true,
      asyncCancellationOutcome: false,
      confirmTakesPreparationTime: false,
      statusAfterConfirm: true,
      marketplaceConfirms: true,
      cancellationAnswerWindowMs: 300_000,
    });
    expect([...(h.engine.adapter(P)?.capabilities.statusSteps ?? [])].sort()).toEqual(["HANDED_OVER", "READY"]);
  });

  it("[D2] [guard] iFood's own reasons are the same for every kind of order", async () => {
    const { h } = mount();
    const all = h.engine.reasons("IFOOD").map((reason) => reason.code);
    for (const deliveredBy of ["MERCHANT", "MARKETPLACE", null]) {
      const orderId = `ifood-${String(deliveredBy)}`;
      await h.seedAcceptance({ clientId: TENANT, orderId, provider: "IFOOD", externalOrderId: orderId, status: "AWAITING", deliveredBy });
      expect((await h.engine.orderReasons(TENANT, orderId)).map((reason) => reason.code)).toEqual(all);
      expect((await h.engine.orderStates(TENANT, [orderId])).get(orderId)?.cancellationReasons).toBeNull();
    }
  });
});
