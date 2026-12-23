import { describe, expect, it } from "vitest";

import type { MarketplaceHttpRequest, MarketplaceHttpResponse } from "../../core/adapter";
import { FETCH_REQUEUE_AGE_MS, MARKETPLACE_FETCH_ORDER_JOB, type FetchOrderJobPayload } from "../../core/fetch-order";
import type { NormalizedEvent } from "../../core/types";
import { createIfoodAdapter } from "../../ifood";
import { IFOOD_ADAPTER_COPY_EN_US } from "../../ifood/en-US";
import { TENANT, createHarness, scriptedHttp, type Harness } from "../../__tests__/harness";
import { createNinetyNineFoodAdapter, NINETY_NINE_FOOD_PROVIDER } from "..";
import { NINETY_NINE_FOOD_ADAPTER_COPY_EN_US } from "../en-US";
import { SPEC_MERCHANT_ID, SPEC_ORDER_ID, foodEvent } from "./fixtures";
import { BAD_SECRET, answer, tokenAnswer } from "./open-platform";
import { ORDER_ID, orderAnswer, storeDelivery } from "./order-bodies";

/**
 * The engine, unchanged, driven through the 99Food adapter end to end:
 * webhook event → the fetch job → ingest → aceite → the confirm request built
 * → the cancellation request built → the marketplace's answer by event.
 *
 * The owner's rule is the point: "the integration engine must be the same for
 * all integrations. Only an adapter is made for each one." 99Food is
 * registered beside iFood, and nothing below names it outside the adapter.
 */

const P = NINETY_NINE_FOOD_PROVIDER;
const ATTEMPT = { attempt: 1, maxAttempts: 3 };
const orderUrl = (call: string): string => `https://openapi.99food.com/v1/order/order/${call}`;

/** The order's detail under the id asked for, for the connected shop. */
const detail = (request: MarketplaceHttpRequest): MarketplaceHttpResponse => {
  const { order_id } = Object.fromEntries(new URL(request.url).searchParams);
  return orderAnswer(storeDelivery({ order_id, shop: { app_shop_id: SPEC_MERCHANT_ID } }));
};
const isStoreToken = (request: MarketplaceHttpRequest) => request.url.endsWith("/v1/auth/authtoken/get");
const STORE_TOKEN = tokenAnswer("store-token", Date.parse("2030-01-01T00:00:00.000Z"));

/** 99Food's API: the store's token, the order detail, and its yes to confirm and cancel. */
function openPlatform(overrides: { order?: (request: MarketplaceHttpRequest) => MarketplaceHttpResponse; call?: MarketplaceHttpResponse } = {}) {
  return scriptedHttp((request) => {
    if (isStoreToken(request)) return STORE_TOKEN;
    if (request.method === "GET") return (overrides.order ?? detail)(request);
    return overrides.call ?? answer(0, "ok", "true");
  });
}

function harness(
  options: {
    http?: ReturnType<typeof scriptedHttp>;
    queueDown?: boolean;
    onCreate?: () => Promise<void>;
  } = {},
) {
  const http = options.http ?? openPlatform();
  const mounted = createHarness({
    http,
    queueDown: options.queueDown,
    onCreate: options.onCreate,
    // Like a real queue: a job id it already took is refused.
    dedupeQueue: true,
    cancellationHooks: true,
    adapters: [
      createIfoodAdapter({ copy: IFOOD_ADAPTER_COPY_EN_US }),
      createNinetyNineFoodAdapter({ copy: NINETY_NINE_FOOD_ADAPTER_COPY_EN_US }),
    ],
  });
  return { h: mounted, http };
}

/**
 * Deliver one 99Food event for the tenant, as the webhook route does. `patch`
 * states what the engine is to be told where 99Food has no event that says it.
 */
async function deliver(subject: Harness, payload: unknown, patch: Partial<NormalizedEvent> = {}) {
  const normalized = subject.engine.normalize(P, payload);
  if (!normalized) throw new Error("did not normalize");
  const event = { ...normalized, ...patch };
  const target = await subject.engine.target(TENANT, P);
  return subject.engine.deliver({
    clientId: TENANT,
    event,
    payload,
    settings: target?.enabled ? { autoAccept: target.autoAccept, ackSlaSeconds: target.ackSlaSeconds } : null,
  });
}

/** Connect 99Food for the tenant, under the spec order's merchant. */
async function connect(subject: Harness, settings: { autoAccept?: boolean } = {}) {
  await subject.connect(P, settings);
  subject.patchIntegration({ externalMerchantId: SPEC_MERCHANT_ID });
}

/** The fetch jobs the queue took so far. */
function fetchJobs(subject: Harness): FetchOrderJobPayload[] {
  return subject.queued
    .filter((job) => job.name === MARKETPLACE_FETCH_ORDER_JOB)
    .map((job) => job.payload as unknown as FetchOrderJobPayload);
}

/** orderNew → the fetch job → an ingested order's host id. */
async function arrive(subject: Harness, orderId: string): Promise<string> {
  await deliver(subject, foodEvent("orderNew", orderId));
  const job = fetchJobs(subject).at(-1);
  if (!job) throw new Error("no fetch queued");
  const outcome = await subject.engine.runFetchOrder(job, ATTEMPT);
  if (outcome.kind !== "ingested") throw new Error(outcome.kind);
  return outcome.orderId;
}

describe("the engine through the 99Food adapter, end to end", () => {
  it("[P1] registers beside iFood and takes its webhook at the one route", () => {
    const { h } = harness();
    expect(h.engine.providers()).toEqual(["IFOOD", P]);
    expect(h.engine.knows(P)).toBe(true);
    expect(h.engine.reasons(P)).toHaveLength(12);
    expect(h.engine.suggestReason(P, { itemUnavailable: true })?.code).toBe("1010");
    expect(h.engine.appLink(P, { externalOrderId: SPEC_ORDER_ID, externalDisplayId: "12345" })).toBe("https://merchant.99app.com/pt-BR/manager");
  });

  it("[P1] records orderNew without calling out, then the fetch job ingests the order's detail", async () => {
    const { h, http } = harness();
    await connect(h);

    const outcome = await deliver(h, foodEvent("orderNew"));

    // The request that delivered the event made no call: the fetch is a job's.
    expect(outcome).toEqual({ kind: "awaitingOrder" });
    expect(http.requests).toEqual([]);
    const [job] = fetchJobs(h);
    expect(job).toEqual({ clientId: TENANT, inboxId: expect.any(String) });
    expect(h.enqueued.at(-1)?.dedupeKey).toBe(`${MARKETPLACE_FETCH_ORDER_JOB}:${job?.inboxId}`);
    expect(h.memory.tables.marketplaceInboxEvent.rows[0]).toMatchObject({ status: "PENDING", error: "order details to fetch" });

    const fetched = await h.engine.runFetchOrder(job!, ATTEMPT);

    expect(fetched).toEqual({ kind: "ingested", orderId: "order-1", unmappedSkus: ["39923"] });
    expect(http.requests.map((r) => `${r.method} ${new URL(r.url).pathname}`)).toEqual([
      "POST /v1/auth/authtoken/get",
      "GET /v1/order/order/detail",
    ]);
    expect(http.requests[1]?.url).toContain(`order_id=${SPEC_ORDER_ID}&auth_token=store-token`);
    expect(h.created[0]?.order).toMatchObject({ provider: P, totalCents: 3_280_700, commissionCents: null });
    expect(h.memory.tables.marketplaceInboxEvent.rows[0]?.status).toBe("PROCESSED");
    // The unmapped SKU is a row on the store's attention list, not a refused order.
    expect((await h.engine.menuLinks({ clientId: TENANT, provider: P, unmappedOnly: true })).map((l) => l.externalSku)).toEqual([
      "39923",
    ]);
    // On the store's acceptance clock, like any marketplace order.
    expect((await h.engine.pending(TENANT)).map((row) => row.provider)).toEqual([P]);
  });

  it("ingests an orderNew that carries its order on arrival, as the same order the fetch reads, and calls nobody", async () => {
    const fetched = harness().h;
    await connect(fetched);
    await arrive(fetched, SPEC_ORDER_ID);
    const { h, http } = harness();
    await connect(h);

    const data = storeDelivery({ order_id: SPEC_ORDER_ID, shop: { app_shop_id: SPEC_MERCHANT_ID } });
    expect(await deliver(h, { ...foodEvent("orderNew"), data })).toMatchObject({ kind: "ingested" });

    expect(http.requests).toEqual([]);
    expect(fetchJobs(h)).toEqual([]);
    expect(h.created[0]?.order).toEqual(fetched.created[0]?.order);
  });

  it("[guard] hands the host the order's note, the cutlery, the locator and the first name, by the webhook and by the fetch, and stores the mark nowhere but in the raw event", async () => {
    const base = storeDelivery({ order_id: SPEC_ORDER_ID, need_cutlery: true, remark: "sem cebola", shop: { app_shop_id: SPEC_MERCHANT_ID } });
    const address = (base.order_info as Record<string, unknown>).receive_address;
    const receive_address = { ...(address as Record<string, unknown>), name: "Ana Privacy  Protection", last_name: "Privacy  Protection" };
    const data = { ...base, order_info: { ...base.order_info, receive_address } };

    const pushed = harness().h;
    await connect(pushed);
    await deliver(pushed, { ...foodEvent("orderNew"), data });
    const fetched = harness({ http: openPlatform({ order: () => orderAnswer(data) }) }).h;
    await connect(fetched);
    await arrive(fetched, SPEC_ORDER_ID);

    for (const h of [pushed, fetched]) {
      expect(h.created).toHaveLength(1);
      expect(h.created[0]?.order).toMatchObject({ note: "sem cebola", needCutlery: true, locator: "00000003", handoverCode: null, buyer: { name: "Ana" } });
      const { marketplaceInboxEvent, ...kept } = h.memory.tables;
      expect(marketplaceInboxEvent.rows[0]).toMatchObject({ status: "PROCESSED", error: null });
      const rows = Object.values(kept).flatMap((table) => table.rows);
      expect(rows.length).toBeGreaterThan(0);
      expect(JSON.stringify([h.created, rows])).not.toMatch(/privacy/iu);
    }
  });

  it("[guard] an orderNew whose own body says it is cancelled gets the fetched one's answer, and creates nothing", async () => {
    const data = storeDelivery({ order_id: SPEC_ORDER_ID, status: 901, shop: { app_shop_id: SPEC_MERCHANT_ID } });
    const { h } = harness({ http: openPlatform({ order: () => orderAnswer(data) }) });
    await connect(h);

    expect(await deliver(h, { ...foodEvent("orderNew"), data })).toEqual({ kind: "awaitingOrder" });
    expect(await h.engine.runFetchOrder(fetchJobs(h)[0]!, ATTEMPT)).toMatchObject({
      kind: "failed",
      reason: expect.stringContaining("99Food order cancelled by the customer (status 901)"),
    });
    expect(h.created).toEqual([]);
  });

  it("an order 99Food does not know (12004) is settled FAILED at the first answer", async () => {
    const { h } = harness({ http: openPlatform({ order: () => answer(12004, "order not exist") }) });
    await connect(h);
    await deliver(h, foodEvent("orderNew"));

    expect(await h.engine.runFetchOrder(fetchJobs(h)[0]!, ATTEMPT)).toMatchObject({ kind: "failed", reason: /12004/ });
    expect(h.created).toEqual([]);
  });

  it("dedups a redelivered orderNew, and a second fetch of a settled row does nothing", async () => {
    const { h, http } = harness();
    await connect(h);
    await arrive(h, SPEC_ORDER_ID);
    const calls = http.requests.length;

    expect(await deliver(h, foodEvent("orderNew"))).toEqual({ kind: "duplicate" });
    expect(await h.engine.runFetchOrder(fetchJobs(h)[0]!, ATTEMPT)).toEqual({
      kind: "skipped",
      reason: "the row is already PROCESSED",
    });
    expect(http.requests).toHaveLength(calls);
    expect(h.created).toHaveLength(1);
  });

  it("[P1] the aceite builds the confirm request: 99Food's order id and the store's token", async () => {
    const { h, http } = harness();
    await connect(h);
    const orderId = await arrive(h, ORDER_ID);

    await h.engine.decide({ clientId: TENANT, orderId, decision: "ACCEPT" });
    expect(h.enqueued.at(-1)).toMatchObject({ name: "marketplace.outbound", payload: { orderId, action: "confirm" } });
    const run = await h.engine.runOutbound({ clientId: TENANT, orderId, action: "confirm" }, ATTEMPT);

    expect(run).toEqual({ kind: "done", action: "confirm" });
    const confirm = http.requests.at(-1);
    expect(confirm?.method).toBe("POST");
    expect(confirm?.url).toBe(orderUrl("confirm"));
    expect(confirm?.body).toBe(`{"order_id":${ORDER_ID},"auth_token":"store-token"}`);
    // The store's token is the one the order was read with, asked once.
    expect(http.requests.filter(isStoreToken)).toHaveLength(1);
    expect(h.acceptance(orderId)?.confirmedAt).toEqual(h.clock.at);
  });

  it("[P1] a refusal builds the cancellation request; 99Food's answer confirms it, and its orderCancel changes nothing", async () => {
    const { h, http } = harness();
    await connect(h);
    const orderId = await arrive(h, ORDER_ID);

    await h.engine.decide({ clientId: TENANT, orderId, decision: "REJECT", reasonCode: "1010", offendingSkus: ["39923"] });
    await h.engine.runOutbound({ clientId: TENANT, orderId, action: "requestCancellation" }, ATTEMPT);

    const request = http.requests.at(-1);
    expect(request?.url).toBe(orderUrl("cancel"));
    expect(JSON.parse(request?.body ?? "{}")).toMatchObject({ reason_id: 1010, auth_token: "store-token" });
    // The answer is the outcome: no event is waited for.
    expect(h.acceptance(orderId)?.cancellationStatus).toBe("CONFIRMED");

    await deliver(h, foodEvent("orderCancel", ORDER_ID));
    expect(h.acceptance(orderId)?.cancellationStatus).toBe("CONFIRMED");
    expect(h.cancellationConfirmed).toEqual([orderId]);
  });

  it("a request 99Food refuses fails the store's request, so a person finishes it on 99Food", async () => {
    const { h } = harness({ http: openPlatform({ call: answer(12010, "Order status does not allow this operation.") }) });
    await connect(h);
    const orderId = await arrive(h, ORDER_ID);
    await h.engine.recordStoreCancellation({ clientId: TENANT, orderId, reasonCode: "1040" });
    await h.engine.runOutbound({ clientId: TENANT, orderId, action: "requestCancellation" }, ATTEMPT);

    expect(h.acceptance(orderId)?.cancellationStatus).toBe("FAILED");
    expect(h.cancellationFailed).toEqual([{ orderId, reason: "REFUSED" }]);
  });

  it("[FUT-4917] a 10002 on the request is our malformed request: UNREACHABLE; a 12010 is 99Food's business answer: REFUSED", async () => {
    for (const [errno, expected] of [
      [10002, "UNREACHABLE"],
      [12010, "REFUSED"],
    ] as const) {
      const { h } = harness({ http: openPlatform({ call: answer(errno, "no") }) });
      await connect(h);
      const orderId = await arrive(h, ORDER_ID);
      await h.engine.recordStoreCancellation({ clientId: TENANT, orderId, reasonCode: "1040" });

      await h.engine.runOutbound({ clientId: TENANT, orderId, action: "requestCancellation" }, ATTEMPT);

      expect(h.acceptance(orderId)).toMatchObject({ cancellationStatus: "FAILED", cancellationFailureReason: expected });
      expect(h.cancellationFailed).toEqual([{ orderId, reason: expected }]);
    }
  });

  it("[FUT-4917] a store token 99Food refuses (14106, the app's secret) is UNREACHABLE", async () => {
    const http = scriptedHttp((request) => (isStoreToken(request) ? BAD_SECRET : answer(0, "ok", "true")));
    const { h } = harness({ http });
    await connect(h);
    // The order came whole in its orderNew, so the cancel is the first call to ask for a token.
    const data = storeDelivery({ order_id: ORDER_ID, shop: { app_shop_id: SPEC_MERCHANT_ID } });
    const arrived = await deliver(h, { ...foodEvent("orderNew", ORDER_ID), data });
    if (arrived.kind !== "ingested") throw new Error(arrived.kind);
    const { orderId } = arrived;
    await h.engine.recordStoreCancellation({ clientId: TENANT, orderId, reasonCode: "1040" });

    await h.engine.runOutbound({ clientId: TENANT, orderId, action: "requestCancellation" }, ATTEMPT);

    expect(h.cancellationFailed).toEqual([{ orderId, reason: "UNREACHABLE" }]);
    expect(http.requests.every(isStoreToken)).toBe(true);
  });

  it("retries a fetch 99Food did not answer, fails it on the last attempt, and the reconciliation re-queues it", async () => {
    const http = openPlatform({ order: () => ({ status: 503, body: "busy" }) });
    const { h } = harness({ http });
    await connect(h);
    await deliver(h, foodEvent("orderNew"));
    const [job] = fetchJobs(h);

    await expect(h.engine.runFetchOrder(job!, ATTEMPT)).rejects.toThrow(/HTTP 503/);
    expect(await h.engine.runFetchOrder(job!, { attempt: 3, maxAttempts: 3 })).toMatchObject({ kind: "failed" });
    expect(h.memory.tables.marketplaceInboxEvent.rows[0]?.status).toBe("FAILED");
    expect(h.created).toEqual([]);

    // Past the job's own retry span, the sweep re-queues under a FRESH key,
    // which a queue that keeps finished job ids still takes.
    h.clock.at = new Date(h.clock.at.getTime() + FETCH_REQUEUE_AGE_MS + 1);
    const [stored] = await h.engine.retryable();
    expect(await h.engine.reprocess(stored!)).toEqual({ kind: "awaitingOrder" });
    expect(fetchJobs(h)).toHaveLength(2);
    expect(new Set(h.queued.filter((job) => job.name === "marketplace.fetch-order").map((job) => job.dedupeKey)).size).toBe(2);
    // The re-queued job fetches again (99Food still answers 503).
    await expect(h.engine.runFetchOrder(fetchJobs(h)[1]!, ATTEMPT)).rejects.toThrow(/HTTP 503/);
  });

  it("[N2] the sweep leaves a row still inside the fetch's retry span alone: no attempt spent, nothing queued", async () => {
    const { h } = harness({ queueDown: true });
    await connect(h);
    await deliver(h, foodEvent("orderNew"));
    const attempts = h.memory.tables.marketplaceInboxEvent.rows[0]?.attempts;

    const [stored] = await h.engine.retryable();
    expect(await h.engine.reprocess(stored!)).toEqual({ kind: "awaitingOrder" });

    expect(h.memory.tables.marketplaceInboxEvent.rows[0]?.attempts).toBe(attempts);
    expect(h.enqueued.filter((job) => job.name === MARKETPLACE_FETCH_ORDER_JOB)).toHaveLength(1);
  });

  it("[B1] an orderCancel that outruns the fetch wins: no pedido, no confirm, the orderNew row IGNORED", async () => {
    const { h, http } = harness({ queueDown: true });
    await connect(h, { autoAccept: true });
    await deliver(h, foodEvent("orderNew"));
    const created = h.memory.tables.marketplaceInboxEvent.rows[0]!;

    // The fetch is held; 99Food cancels meanwhile.
    expect(await deliver(h, foodEvent("orderCancel"))).toEqual({ kind: "cancelled" });
    expect(await deliver(h, foodEvent("orderCancel"))).toEqual({ kind: "duplicate" });
    // Another event cancelling the same order changes nothing either.
    expect(await deliver(h, foodEvent("orderCancel"), { eventId: "redelivered" })).toEqual({ kind: "cancelled" });
    const outcome = await h.engine.runFetchOrder({ clientId: TENANT, inboxId: String(created.id) }, ATTEMPT);

    expect(outcome).toEqual({ kind: "skipped", reason: "cancelled before its order body arrived" });
    expect(http.requests.some((request) => request.method === "GET")).toBe(true);
    expect(h.created).toEqual([]);
    expect(h.accepted).toEqual([]);
    expect(h.enqueued.filter((job) => job.name === "marketplace.outbound")).toEqual([]);
    expect(created.status).toBe("IGNORED");
  });

  it("[N3] the acceptance window counts from the event's arrival, not from a delayed fetch", async () => {
    const { h } = harness();
    await connect(h);
    const arrived = h.clock.at;
    await deliver(h, foodEvent("orderNew"));
    h.clock.at = new Date(arrived.getTime() + 3 * 60_000);

    const outcome = await h.engine.runFetchOrder(fetchJobs(h)[0]!, ATTEMPT);
    if (outcome.kind !== "ingested") throw new Error(outcome.kind);

    expect(h.acceptance(outcome.orderId)?.acknowledgeBy).toEqual(new Date(arrived.getTime() + 300_000));
  });

  it("[NEW-2] the arrival moves ONLY the deadline: the liveness stamp and an auto-accept's time are the ingest's", async () => {
    const { h } = harness();
    await connect(h, { autoAccept: true });
    const arrived = h.clock.at;
    await deliver(h, foodEvent("orderNew"));
    const ingestedAt = new Date(arrived.getTime() + 3 * 60_000);
    h.clock.at = ingestedAt;

    const outcome = await h.engine.runFetchOrder(fetchJobs(h)[0]!, ATTEMPT);
    if (outcome.kind !== "ingested") throw new Error(outcome.kind);

    expect(h.acceptance(outcome.orderId)).toMatchObject({
      status: "ACCEPTED",
      acknowledgeBy: new Date(arrived.getTime() + 300_000),
      acknowledgedAt: ingestedAt,
    });
    expect(h.memory.tables.marketplaceIntegration.rows[0]?.lastEventAt).toEqual(ingestedAt);
  });

  it("[NEW-1] an orderCancel that lands while the fetched order is being written still wins, through the cancel path", async () => {
    const box: { h?: Harness } = {};
    const { h } = harness({
      // 99Food's orderCancel arrives inside the ingest's transaction, before the acceptance row exists.
      onCreate: async () => {
        if (box.h) expect(await deliver(box.h, foodEvent("orderCancel"))).toEqual({ kind: "cancelled" });
      },
    });
    box.h = h;
    await connect(h, { autoAccept: true });
    await deliver(h, foodEvent("orderNew"));

    const outcome = await h.engine.runFetchOrder(fetchJobs(h)[0]!, ATTEMPT);
    if (outcome.kind !== "ingested") throw new Error(outcome.kind);

    expect(h.acceptance(outcome.orderId)?.status).toBe("REJECTED");
    expect(h.refused).toEqual([{ orderId: outcome.orderId, reason: "CANCELLED" }]);
    // The confirm auto-accept queued is no longer owed.
    expect(await h.engine.runOutbound({ clientId: TENANT, orderId: outcome.orderId, action: "confirm" }, ATTEMPT)).toMatchObject({
      kind: "skipped",
    });
  });

  it("[N5][NEW-3] settles an order naming another merchant FAILED, and fetches it again once the id is corrected", async () => {
    const { h } = harness();
    await connect(h);
    h.patchIntegration({ externalMerchantId: "another-merchant" });
    await deliver(h, foodEvent("orderNew"));

    const outcome = await h.engine.runFetchOrder(fetchJobs(h)[0]!, ATTEMPT);

    expect(outcome).toMatchObject({ kind: "failed", reason: /names merchant/ });
    expect(h.created).toEqual([]);
    expect(h.memory.tables.marketplaceInboxEvent.rows[0]).toMatchObject({ status: "FAILED", error: /names merchant/ });
    expect(h.logged.some((line) => line.level === "error" && /names merchant/.test(line.message))).toBe(true);

    // The store corrects its merchant id; the sweep retries within its bound.
    h.patchIntegration({ externalMerchantId: SPEC_MERCHANT_ID });
    h.clock.at = new Date(h.clock.at.getTime() + FETCH_REQUEUE_AGE_MS + 1);
    const [stored] = await h.engine.retryable();
    expect(await h.engine.reprocess(stored!)).toEqual({ kind: "awaitingOrder" });
    expect(await h.engine.runFetchOrder(fetchJobs(h).at(-1)!, ATTEMPT)).toMatchObject({ kind: "ingested" });
  });

  it("a held fetch (the host's queue answers no) leaves the row PENDING and says so", async () => {
    const { h, http } = harness({ queueDown: true });
    await connect(h);

    expect(await deliver(h, foodEvent("orderNew"))).toEqual({ kind: "awaitingOrder" });
    expect(http.requests).toEqual([]);
    expect(h.memory.tables.marketplaceInboxEvent.rows[0]?.status).toBe("PENDING");
    expect(h.logged.some((line) => line.level === "warn" && line.message.includes(MARKETPLACE_FETCH_ORDER_JOB))).toBe(true);
  });

  it("refuses the fetch with no credentials on file, and skips it while the connection is off", async () => {
    const { h, http } = harness();
    await connect(h);
    await deliver(h, foodEvent("orderNew"));
    const [job] = fetchJobs(h);

    h.patchIntegration({ enabled: false });
    expect(await h.engine.runFetchOrder(job!, ATTEMPT)).toEqual({ kind: "skipped", reason: "integration is not enabled" });
    h.patchIntegration({ enabled: true, credentials: "" });
    expect(await h.engine.runFetchOrder(job!, ATTEMPT)).toMatchObject({ kind: "failed", reason: /no credentials/ });
    expect(http.requests).toEqual([]);
  });
});
