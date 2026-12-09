import { describe, expect, it } from "vitest";

import {
  CancellationReasonsRetryError,
  MARKETPLACE_CANCELLATION_REASONS_JOB,
  REASONS_REFRESH_DELAY_MS,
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
 * `{ reason: "<label>", cancellationCode: "<code>" }` with a code of that list (FUT-6440).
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
  it("[R4] a code iFood listed for this order is taken, and the request body carries it as cancellationCode", async () => {
    const http = api();
    const h = createHarness({ http });
    const orderId = await ingested(h);
    await h.engine.runCancellationReasons(reasonsJob(orderId), FIRST);

    expect(await h.engine.decide({ clientId: TENANT, orderId, decision: "REJECT", reasonCode: "510" })).toMatchObject({ kind: "decided" });
    expect((await h.engine.runOutbound({ clientId: TENANT, orderId, action: "requestCancellation" }, FIRST)).kind).toBe("done");

    const request = http.requests.find((r) => r.url.endsWith("/requestCancellation"));
    expect(JSON.parse(request?.body ?? "{}")).toEqual({ reason: "MOTIVO NOVO", cancellationCode: "510" });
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
    expect(JSON.parse(request?.body ?? "{}")).toEqual({ reason: "Item unavailable", cancellationCode: "503" });
  });

  it("[R8] an empty list is not kept: the static list stays the order's", async () => {
    const h = createHarness({ http: api({ status: 200, body: JSON.stringify({ reasons: [] }) }) });
    const orderId = await ingested(h);

    expect((await h.engine.runCancellationReasons(reasonsJob(orderId), FIRST)).kind).toBe("skipped");
    expect((await h.engine.orderReasons(TENANT, orderId)).map((r) => r.code)).toEqual(h.engine.reasons("IFOOD").map((r) => r.code));
  });

  it("[R6] with the static fallback the body is still { reason, cancellationCode }", async () => {
    const http = api();
    const h = createHarness({ http });
    const orderId = await ingested(h);

    await h.engine.decide({ clientId: TENANT, orderId, decision: "REJECT", reasonCode: "503" });
    await h.engine.runOutbound({ clientId: TENANT, orderId, action: "requestCancellation" }, FIRST);

    const request = http.requests.find((r) => r.url.endsWith("/requestCancellation"));
    expect(JSON.parse(request?.body ?? "{}")).toEqual({ reason: "Item unavailable", cancellationCode: "503" });
  });
});

/**
 * iFood's codes differ before and after an order is confirmed: a list read at
 * ingest, before the confirm, is stale for a cancel after it (a 400 from
 * `requestCancellation`). The list is read again after an accepted confirm and
 * right before each request, and iFood's refusal reaches the host.
 */
describe("the reasons follow the order after its confirmation", () => {
  const AFTER = { reasons: [{ code: "501", description: "PROBLEMAS DE SISTEMA" }, { code: "509", description: "DIFICULDADES INTERNAS" }] };

  function liveApi(lists: { status: number; body: string }[], cancel: { status: number; body: string } = { status: 202, body: "" }) {
    let read = 0;
    return scriptedHttp((request) => {
      if (request.url.endsWith("/token")) return TOKEN;
      if (request.url.endsWith("/cancellationReasons")) return lists[Math.min(read++, lists.length - 1)]!;
      if (request.url.endsWith("/requestCancellation")) return cancel;
      return { status: 202, body: "" };
    });
  }

  it("[R9] an accepted confirm queues a delayed refresh, and the refresh replaces the kept list", async () => {
    const http = liveApi([
      { status: 200, body: JSON.stringify(LIVE) },
      { status: 200, body: JSON.stringify(AFTER) },
    ]);
    const h = createHarness({ http });
    const orderId = await ingested(h);
    await h.engine.runCancellationReasons(reasonsJob(orderId), FIRST);
    await h.engine.decide({ clientId: TENANT, orderId, decision: "ACCEPT" });
    expect((await h.engine.runOutbound({ clientId: TENANT, orderId, action: "confirm" }, FIRST)).kind).toBe("done");

    const refresh = h.conformityJobs.find((job) => (job.payload as CancellationReasonsJobPayload).refresh === true);
    expect(refresh).toEqual({
      name: MARKETPLACE_CANCELLATION_REASONS_JOB,
      payload: { clientId: TENANT, orderId, refresh: true },
      dedupeKey: `${MARKETPLACE_CANCELLATION_REASONS_JOB}:${orderId}:refresh`,
      delayMs: REASONS_REFRESH_DELAY_MS,
    });
    expect(await h.engine.runCancellationReasons(refresh!.payload as CancellationReasonsJobPayload, FIRST)).toEqual({ kind: "done", count: 2 });
    expect((await h.engine.orderReasons(TENANT, orderId)).map((r) => r.code)).toEqual(["501", "509"]);
  });

  it("[R10] a cancellation reads the order's reasons right before the request and keeps them", async () => {
    const http = liveApi([
      { status: 200, body: JSON.stringify(LIVE) },
      { status: 200, body: JSON.stringify(AFTER) },
    ]);
    const h = createHarness({ http });
    const orderId = await ingested(h);
    await h.engine.runCancellationReasons(reasonsJob(orderId), FIRST);
    await h.engine.decide({ clientId: TENANT, orderId, decision: "REJECT", reasonCode: "501" });
    http.requests.length = 0;

    expect((await h.engine.runOutbound({ clientId: TENANT, orderId, action: "requestCancellation" }, FIRST)).kind).toBe("done");
    const urls = http.requests.filter((r) => !r.url.endsWith("/token")).map((r) => `${r.method} ${r.url.split("/").pop()}`);
    expect(urls).toEqual(["GET cancellationReasons", "POST requestCancellation"]);
    expect((await h.engine.orderReasons(TENANT, orderId)).map((r) => r.code)).toEqual(["501", "509"]);
  });

  it("[R11] a read that fails right before the request still sends it, with the list kept as it was", async () => {
    const http = liveApi([
      { status: 200, body: JSON.stringify(LIVE) },
      { status: 500, body: "down" },
    ]);
    const h = createHarness({ http });
    const orderId = await ingested(h);
    await h.engine.runCancellationReasons(reasonsJob(orderId), FIRST);
    await h.engine.decide({ clientId: TENANT, orderId, decision: "REJECT", reasonCode: "510" });

    expect((await h.engine.runOutbound({ clientId: TENANT, orderId, action: "requestCancellation" }, FIRST)).kind).toBe("done");
    const request = http.requests.find((r) => r.url.endsWith("/requestCancellation"));
    expect(JSON.parse(request?.body ?? "{}")).toEqual({ reason: "MOTIVO NOVO", cancellationCode: "510" });
    expect((await h.engine.orderReasons(TENANT, orderId)).map((r) => r.code)).toEqual(["501", "510"]);
  });

  it("[R12] iFood's refusal in its answer reaches the host with its status, code and message", async () => {
    const refusal = { code: "InvalidParameter", message: "Invalid cancellation code" };
    const http = liveApi([{ status: 200, body: JSON.stringify(LIVE) }], { status: 400, body: JSON.stringify(refusal) });
    const h = createHarness({ http, cancellationHooks: true });
    const orderId = await ingested(h);
    await h.engine.runCancellationReasons(reasonsJob(orderId), FIRST);
    await h.engine.decide({ clientId: TENANT, orderId, decision: "REJECT", reasonCode: "510" });

    expect((await h.engine.runOutbound({ clientId: TENANT, orderId, action: "requestCancellation" }, FIRST)).kind).toBe("failed");
    expect(h.cancellationFailureDetails).toEqual([
      { orderId, detail: { status: 400, code: "InvalidParameter", message: "Invalid cancellation code" } },
    ]);
  });
});
