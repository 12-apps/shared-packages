import { describe, expect, it } from "vitest";

import {
  CancellationReasonsRetryError,
  MARKETPLACE_CANCELLATION_REASONS_JOB,
  type CancellationReasonsJobPayload,
} from "../core/order-reasons";
import { TENANT, createHarness, deliverIfood, ifoodPlaced, scriptedHttp, type Harness } from "./harness";

/* eslint-disable test-flakiness/no-test-isolation --
   Every case builds its OWN harness (`createHarness`) inside the case, and its
   engine, database and queue are local to it: the rule reads a call on that
   local as a write to shared state. */

/**
 * FUT-5984 gap 1, ADOPTING.md §12 cases R1-R6: an iFood order's cancellation
 * reasons are read live (`GET /order/v1.0/orders/{id}/cancellationReasons`) in
 * a job after the ingest's commit, kept on the order for its life, and the
 * static list is only the fallback when that read failed. The request sends
 * `{ reason: "<code>" }` with a code of that list.
 */

const FIRST = { attempt: 1, maxAttempts: 3 };
const LAST = { attempt: 3, maxAttempts: 3 };
const TOKEN = { status: 200, body: JSON.stringify({ accessToken: "tok-1", expiresIn: 3600 }) };
const REASONS_URL = "https://merchant-api.ifood.com.br/order/v1.0/orders/ext-1/cancellationReasons";
const LIVE = { reasons: [{ code: "501", description: "PROBLEMAS DE SISTEMA" }, { code: "510", description: "MOTIVO NOVO" }] };

function api(reasons: { status: number; body: string } = { status: 200, body: JSON.stringify(LIVE) }) {
  return scriptedHttp((request) => {
    if (request.url.endsWith("/token")) return TOKEN;
    if (request.url.endsWith("/cancellationReasons")) return reasons;
    return { status: 202, body: "" };
  });
}

async function ingested(h: Harness): Promise<string> {
  await h.connect();
  const outcome = await deliverIfood(h, ifoodPlaced("ext-1"));
  if (outcome.kind !== "ingested") throw new Error(outcome.kind);
  return outcome.orderId;
}

const reasonsJob = (orderId: string): CancellationReasonsJobPayload => ({ clientId: TENANT, orderId });

describe("the live reasons are read in a job, never in the request", () => {
  it("[R1] an ingested iFood order queues the read after the commit; the ingest calls nobody", async () => {
    const http = api();
    const h = createHarness({ http });
    const orderId = await ingested(h);

    expect(http.requests).toHaveLength(0);
    expect(h.conformityJobs.filter((job) => job.name === MARKETPLACE_CANCELLATION_REASONS_JOB)).toEqual([
      {
        name: MARKETPLACE_CANCELLATION_REASONS_JOB,
        // Not auto-accepted: the job also applies a confirmation that outran the order (C5).
        payload: { clientId: TENANT, orderId, deferredConfirmations: true },
        dedupeKey: `${MARKETPLACE_CANCELLATION_REASONS_JOB}:${orderId}`,
        delayMs: undefined,
      },
    ]);
  });

  it("[R2] the job reads them with the bearer and keeps them on the order; the order's reasons are iFood's", async () => {
    const http = api();
    const h = createHarness({ http });
    const orderId = await ingested(h);

    expect(await h.engine.runCancellationReasons(reasonsJob(orderId), FIRST)).toEqual({ kind: "done", count: 2 });
    const read = http.requests.find((request) => request.url === REASONS_URL);
    expect(read).toMatchObject({ method: "GET", headers: { Authorization: "Bearer tok-1" } });

    const reasons = await h.engine.orderReasons(TENANT, orderId);
    expect(reasons.map((reason) => reason.code)).toEqual(["501", "510"]);
    // A code the pack names keeps the pack's label; one it does not carries iFood's own words.
    expect(reasons[1]).toEqual({ code: "510", label: "MOTIVO NOVO", itemUnavailable: false, needsItems: false });
    expect((await h.engine.orderStates(TENANT, [orderId])).get(orderId)?.cancellationReasons?.map((r) => r.code)).toEqual(["501", "510"]);

    // Kept for the order's life: a second run calls nobody.
    http.requests.length = 0;
    expect((await h.engine.runCancellationReasons(reasonsJob(orderId), FIRST)).kind).toBe("skipped");
    expect(http.requests).toHaveLength(0);
  });

  it("[R3] a read that fails is retried, then the static list is the fallback", async () => {
    const http = api({ status: 500, body: "down" });
    const h = createHarness({ http });
    const orderId = await ingested(h);

    await expect(h.engine.runCancellationReasons(reasonsJob(orderId), FIRST)).rejects.toBeInstanceOf(CancellationReasonsRetryError);
    expect((await h.engine.runCancellationReasons(reasonsJob(orderId), LAST)).kind).toBe("failed");

    expect((await h.engine.orderReasons(TENANT, orderId)).map((reason) => reason.code)).toEqual(
      h.engine.reasons("IFOOD").map((reason) => reason.code),
    );
    expect((await h.engine.orderStates(TENANT, [orderId])).get(orderId)?.cancellationReasons ?? null).toBeNull();
  });
});

describe("a refusal uses the order's own list", () => {
  it("[R4] a code iFood listed for this order is taken, and the request body is exactly { reason: code }", async () => {
    const http = api();
    const h = createHarness({ http });
    const orderId = await ingested(h);
    await h.engine.runCancellationReasons(reasonsJob(orderId), FIRST);

    expect(await h.engine.decide({ clientId: TENANT, orderId, decision: "REJECT", reasonCode: "510" })).toMatchObject({ kind: "decided" });
    expect((await h.engine.runOutbound({ clientId: TENANT, orderId, action: "requestCancellation" }, FIRST)).kind).toBe("done");

    const request = http.requests.find((r) => r.url.endsWith("/requestCancellation"));
    expect(JSON.parse(request?.body ?? "{}")).toEqual({ reason: "510" });
  });

  it("[R5] a code iFood did not list for this order is refused, naming the order's codes", async () => {
    const h = createHarness({ http: api() });
    const orderId = await ingested(h);
    await h.engine.runCancellationReasons(reasonsJob(orderId), FIRST);

    expect(await h.engine.decide({ clientId: TENANT, orderId, decision: "REJECT", reasonCode: "503" })).toEqual({
      kind: "invalidReason",
      problem: "INVALID_REASON",
      validCodes: ["501", "510"],
    });
  });

  it("[R7] a code validated against the static list before the order's list landed is still sent", async () => {
    const http = api();
    const h = createHarness({ http });
    const orderId = await ingested(h);
    await h.engine.decide({ clientId: TENANT, orderId, decision: "REJECT", reasonCode: "503" });
    await h.engine.runCancellationReasons(reasonsJob(orderId), FIRST);

    expect((await h.engine.runOutbound({ clientId: TENANT, orderId, action: "requestCancellation" }, FIRST)).kind).toBe("done");
    const request = http.requests.find((r) => r.url.endsWith("/requestCancellation"));
    expect(JSON.parse(request?.body ?? "{}")).toEqual({ reason: "503" });
  });

  it("[R8] an empty list is not kept: the static list stays the order's", async () => {
    const h = createHarness({ http: api({ status: 200, body: JSON.stringify({ reasons: [] }) }) });
    const orderId = await ingested(h);

    expect((await h.engine.runCancellationReasons(reasonsJob(orderId), FIRST)).kind).toBe("skipped");
    expect((await h.engine.orderReasons(TENANT, orderId)).map((r) => r.code)).toEqual(h.engine.reasons("IFOOD").map((r) => r.code));
  });

  it("[R6] with the static fallback the body is still { reason: code }", async () => {
    const http = api();
    const h = createHarness({ http });
    const orderId = await ingested(h);

    await h.engine.decide({ clientId: TENANT, orderId, decision: "REJECT", reasonCode: "503" });
    await h.engine.runOutbound({ clientId: TENANT, orderId, action: "requestCancellation" }, FIRST);

    const request = http.requests.find((r) => r.url.endsWith("/requestCancellation"));
    expect(JSON.parse(request?.body ?? "{}")).toEqual({ reason: "503" });
  });
});
