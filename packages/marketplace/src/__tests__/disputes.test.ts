import { describe, expect, it } from "vitest";

import { DisputeAnswerRetryError } from "../core/dispute-job";
import { createNinetyNineFoodAdapter } from "../99food";
import { NINETY_NINE_FOOD_ADAPTER_COPY_EN_US } from "../99food/en-US";
import { createIfoodAdapter } from "../ifood";
import { IFOOD_ADAPTER_COPY_EN_US } from "../ifood/en-US";
import { DISPUTE_ID, ifoodDispute, ifoodSettlement } from "./dispute-fixtures";
import { TENANT, createHarness, deliverIfood, ifoodPlaced, scriptedHttp, type Harness } from "./harness";

/* eslint-disable test-flakiness/no-test-isolation --
   Every case builds its OWN harness (`createHarness`) inside the case; the
   rule reads a call on that local as a write to shared state. */

/**
 * The engine's half of FUT-6099 (ADOPTING §14.1, the cases by id): iFood's
 * Negotiation Platform. A dispute opens on HSD, is kept per order, is answered
 * through a durable job (accept, reject with one of iFood's reasons, or one of
 * the alternatives iFood sent), and closes on HSS. Every case failed on `main`:
 * nothing there handled a dispute.
 */

const TOKEN = { status: 200, body: JSON.stringify({ accessToken: "tok-1", expiresIn: 3600 }) };
const FIRST = { attempt: 1, maxAttempts: 3 };
const LAST = { attempt: 3, maxAttempts: 3 };
const DISPUTES_API = `https://merchant-api.ifood.com.br/order/v1.0/disputes/${DISPUTE_ID}`;

/** A connected store whose order ext-1 was ingested and accepted. */
async function acceptedOrder(h: Harness): Promise<string> {
  await h.connect();
  const outcome = await deliverIfood(h, ifoodPlaced("ext-1"));
  if (outcome.kind !== "ingested") throw new Error(outcome.kind);
  await h.engine.decide({ clientId: TENANT, orderId: outcome.orderId, decision: "ACCEPT" });
  return outcome.orderId;
}

/** An accepted order with an open dispute. */
async function disputed(h: Harness, overrides: Record<string, unknown> = {}): Promise<string> {
  const orderId = await acceptedOrder(h);
  const outcome = await deliverIfood(h, ifoodDispute("ext-1", overrides));
  if (outcome.kind !== "dispute") throw new Error(outcome.kind);
  return orderId;
}

function disputeRow(h: Harness): Record<string, unknown> | undefined {
  return h.memory.tables.marketplaceDispute.rows.find((row) => row.disputeId === DISPUTE_ID);
}

function answerJobs(h: Harness) {
  return h.queued.filter((job) => job.name === "marketplace.dispute-answer");
}

describe("D1–D5: a dispute opens and closes on iFood's events", () => {
  it("D1 HSD on an accepted order: kept OPEN with what iFood sent; the order is untouched", async () => {
    const h = createHarness({ disputeHook: true });
    const orderId = await acceptedOrder(h);
    const before = { ...h.acceptance(orderId) };

    const outcome = await deliverIfood(h, ifoodDispute("ext-1"));

    expect(outcome).toEqual({ kind: "dispute", orderId, disputeId: DISPUTE_ID, change: "opened" });
    const [view] = await h.engine.disputes({ clientId: TENANT, orderIds: [orderId] });
    expect(view).toMatchObject({
      disputeId: DISPUTE_ID,
      orderId,
      provider: "IFOOD",
      status: "OPEN",
      action: "PARTIAL_CANCELLATION",
      handshakeType: "AFTER_DELIVERY_PARTIALLY",
      reason: "Faltou item",
      message: "Veio só 1 Baly, eu pedi 2.",
      evidenceUrls: ["https://cdn.ifood.com.br/evidence/1.jpg"],
      items: [{ name: "Baly Energético · Melancia", quantity: 2, amountCents: 2980 }],
      requestedAmountCents: 1490,
      expiresAt: new Date("2026-11-11T12:05:00.000Z"),
      openedAt: new Date("2026-11-11T11:55:00.000Z"),
      timeoutAction: "ACCEPT_CANCELLATION",
      alternatives: [
        { id: "alt-refund", type: "REFUND", maxAmountCents: 1490, allowedMinutes: [] },
        { id: "alt-time", type: "ADDITIONAL_TIME", maxAmountCents: null, allowedMinutes: [10, 20] },
      ],
      rejectReasons: [
        { code: "STOCK_CHECKED", description: "Conferimos o estoque" },
        { code: "OTHER", description: "Outro problema" },
      ],
      answer: null,
      failure: null,
      settlement: null,
    });
    expect(h.acceptance(orderId)).toEqual(before);
    expect(h.disputeCalls).toEqual([{ orderId, change: { kind: "opened", disputeId: DISPUTE_ID } }]);
    expect(h.published).toContain(TENANT);
    expect(h.http.requests.filter((r) => r.url.includes("/disputes/"))).toHaveLength(0);
  });

  it("D2 a redelivered HSD is a duplicate; another event id for the same dispute keeps one row", async () => {
    const h = createHarness();
    await disputed(h);

    expect(await deliverIfood(h, ifoodDispute("ext-1"))).toEqual({ kind: "duplicate" });
    const again = await deliverIfood(h, ifoodDispute("ext-1", {}, "evt-other"));

    expect(again).toMatchObject({ kind: "dispute", change: "unchanged" });
    expect(h.memory.tables.marketplaceDispute.rows).toHaveLength(1);
  });

  it("D3 an HSD before its order waits PENDING and the reconcile pass applies it", async () => {
    const h = createHarness();
    await h.connect();

    expect(await deliverIfood(h, ifoodDispute("ext-1"))).toEqual({ kind: "ignored", reason: "dispute before its order" });
    const placed = await deliverIfood(h, ifoodPlaced("ext-1"));
    if (placed.kind !== "ingested") throw new Error(placed.kind);
    const owed = (await h.engine.retryable()).filter((row) => (row.payload as { code?: string }).code === "HSD");
    const outcomes = await Promise.all(owed.map((row) => h.engine.reprocess(row)));

    expect(outcomes).toEqual([{ kind: "dispute", orderId: placed.orderId, disputeId: DISPUTE_ID, change: "opened" }]);
  });

  it("D4 HSS closes it with iFood's outcome; the host hears it", async () => {
    const h = createHarness({ disputeHook: true });
    const orderId = await disputed(h);

    const outcome = await deliverIfood(h, ifoodSettlement("ext-1", "ALTERNATIVE_REPLIED"));

    expect(outcome).toEqual({ kind: "dispute", orderId, disputeId: DISPUTE_ID, change: "settled" });
    const [view] = await h.engine.disputes({ clientId: TENANT, orderIds: [orderId] });
    expect(view).toMatchObject({
      status: "SETTLED",
      settlement: { outcome: "ALTERNATIVE_REPLIED", at: new Date("2026-11-11T12:10:00.000Z"), amountCents: 745 },
    });
    expect(h.disputeCalls.at(-1)).toEqual({ orderId, change: { kind: "settled", disputeId: DISPUTE_ID } });
  });

  it("D5 an HSS before its HSD waits PENDING", async () => {
    const h = createHarness();
    await acceptedOrder(h);

    expect(await deliverIfood(h, ifoodSettlement("ext-1", "EXPIRED"))).toEqual({ kind: "ignored", reason: "settlement before its dispute" });
  });

  it("D15 an HSD on an order already concluded is kept: a dispute does not read the acceptance's status", async () => {
    const h = createHarness();
    const orderId = await acceptedOrder(h);
    h.patchAcceptance(orderId, { status: "REJECTED" });

    expect(await deliverIfood(h, ifoodDispute("ext-1"))).toMatchObject({ kind: "dispute", change: "opened" });
  });
});

describe("D6–D10: the store answers, queued and judged locally", () => {
  it("D6 ACCEPT: claimed SENDING and queued, no call in the request; the job posts accept and stamps ANSWERED", async () => {
    const h = createHarness({ http: scriptedHttp([TOKEN, { status: 202, body: "" }]) });
    const orderId = await disputed(h);

    const result = await h.engine.answerDispute({ clientId: TENANT, disputeId: DISPUTE_ID, answer: { kind: "ACCEPT" } });

    expect(result).toMatchObject({ kind: "queued", dispute: { status: "SENDING", answer: { kind: "ACCEPT", at: h.clock.at } } });
    expect(h.http.requests).toHaveLength(0);
    const [job] = answerJobs(h);
    expect(job?.payload).toEqual({ clientId: TENANT, disputeId: DISPUTE_ID });

    await h.engine.runDisputeAnswer({ clientId: TENANT, disputeId: DISPUTE_ID }, FIRST);

    expect(h.http.requests[1]).toMatchObject({ method: "POST", url: `${DISPUTES_API}/accept` });
    expect(h.http.requests[1]?.body).toBeUndefined();
    const [view] = await h.engine.disputes({ clientId: TENANT, orderIds: [orderId] });
    expect(view).toMatchObject({ status: "ANSWERED", failure: null });
  });

  it("D6b R16: when iFood lists accept reasons, the first is sent; the person gives none", async () => {
    const h = createHarness({ http: scriptedHttp([TOKEN, { status: 202, body: "" }]) });
    await disputed(h, { acceptCancellationReasons: [{ code: "R1", description: "x" }, { code: "R2", description: "y" }] });

    await h.engine.answerDispute({ clientId: TENANT, disputeId: DISPUTE_ID, answer: { kind: "ACCEPT" } });
    await h.engine.runDisputeAnswer({ clientId: TENANT, disputeId: DISPUTE_ID }, FIRST);

    expect(JSON.parse(h.http.requests[1]?.body ?? "null")).toEqual({ reason: "R1" });
  });

  it("D7 REJECT takes only a reason iFood sent for this dispute, and sends it", async () => {
    const h = createHarness({ http: scriptedHttp([TOKEN, { status: 202, body: "" }]) });
    await disputed(h);

    expect(
      await h.engine.answerDispute({ clientId: TENANT, disputeId: DISPUTE_ID, answer: { kind: "REJECT", reasonCode: "MADE_UP" } }),
    ).toEqual({ kind: "refused", code: "INVALID_REASON" });
    await h.engine.answerDispute({ clientId: TENANT, disputeId: DISPUTE_ID, answer: { kind: "REJECT", reasonCode: "STOCK_CHECKED" } });
    await h.engine.runDisputeAnswer({ clientId: TENANT, disputeId: DISPUTE_ID }, FIRST);

    expect(h.http.requests[1]).toMatchObject({ method: "POST", url: `${DISPUTES_API}/reject` });
    expect(JSON.parse(h.http.requests[1]?.body ?? "null")).toEqual({ reason: "STOCK_CHECKED" });
  });

  it("D8 a refund alternative: capped at iFood's max, sent as cents in a string", async () => {
    const h = createHarness({ http: scriptedHttp([TOKEN, { status: 202, body: "" }]) });
    await disputed(h);
    const ask = (amountCents: number) =>
      h.engine.answerDispute({ clientId: TENANT, disputeId: DISPUTE_ID, answer: { kind: "ALTERNATIVE", alternativeId: "alt-refund", amountCents } });

    expect(await ask(1491)).toEqual({ kind: "refused", code: "INVALID_AMOUNT" });
    expect(await ask(0)).toEqual({ kind: "refused", code: "INVALID_AMOUNT" });
    expect(await ask(7.5)).toEqual({ kind: "refused", code: "INVALID_AMOUNT" });
    expect(
      await h.engine.answerDispute({ clientId: TENANT, disputeId: DISPUTE_ID, answer: { kind: "ALTERNATIVE", alternativeId: "nope", amountCents: 100 } }),
    ).toEqual({ kind: "refused", code: "INVALID_ALTERNATIVE" });
    expect(await ask(745)).toMatchObject({ kind: "queued", dispute: { answer: { kind: "ALTERNATIVE", alternativeId: "alt-refund", amountCents: 745 } } });
    await h.engine.runDisputeAnswer({ clientId: TENANT, disputeId: DISPUTE_ID }, FIRST);

    expect(h.http.requests[1]).toMatchObject({ method: "POST", url: `${DISPUTES_API}/alternatives/alt-refund` });
    expect(JSON.parse(h.http.requests[1]?.body ?? "null")).toEqual({
      type: "REFUND",
      metadata: { amount: { value: "745", currency: "BRL" } },
    });
  });

  it("D9 more time: only the minutes iFood allows", async () => {
    const h = createHarness({ http: scriptedHttp([TOKEN, { status: 202, body: "" }]) });
    await disputed(h);
    const ask = (minutes: number) =>
      h.engine.answerDispute({ clientId: TENANT, disputeId: DISPUTE_ID, answer: { kind: "ALTERNATIVE", alternativeId: "alt-time", minutes } });

    expect(await ask(15)).toEqual({ kind: "refused", code: "INVALID_MINUTES" });
    expect(await ask(20)).toMatchObject({ kind: "queued" });
    await h.engine.runDisputeAnswer({ clientId: TENANT, disputeId: DISPUTE_ID }, FIRST);

    expect(JSON.parse(h.http.requests[1]?.body ?? "null")).toEqual({
      type: "ADDITIONAL_TIME",
      metadata: { additionalTimeInMinutes: 20 },
    });
  });

  it("D10 past iFood's deadline, a second answer, an unknown dispute: refused locally, nothing queued", async () => {
    const h = createHarness();
    await disputed(h);

    expect(await h.engine.answerDispute({ clientId: TENANT, disputeId: "nope", answer: { kind: "ACCEPT" } })).toEqual({
      kind: "refused",
      code: "NOT_FOUND",
    });
    h.setNow(new Date("2026-11-11T12:05:00.000Z"));
    expect(await h.engine.answerDispute({ clientId: TENANT, disputeId: DISPUTE_ID, answer: { kind: "ACCEPT" } })).toEqual({
      kind: "refused",
      code: "EXPIRED",
    });
    h.setNow(new Date("2026-11-11T12:00:00.000Z"));
    await h.engine.answerDispute({ clientId: TENANT, disputeId: DISPUTE_ID, answer: { kind: "ACCEPT" } });
    expect(await h.engine.answerDispute({ clientId: TENANT, disputeId: DISPUTE_ID, answer: { kind: "ACCEPT" } })).toEqual({
      kind: "refused",
      code: "ALREADY_ANSWERED",
    });
    expect(answerJobs(h)).toHaveLength(1);
  });
});

describe("D11: what iFood answers the job", () => {
  async function sent(responses: readonly { status: number; body: string }[]): Promise<Harness> {
    const h = createHarness({ http: scriptedHttp([TOKEN, ...responses]) });
    await disputed(h);
    await h.engine.answerDispute({ clientId: TENANT, disputeId: DISPUTE_ID, answer: { kind: "ACCEPT" } });
    return h;
  }

  it("422 DISPUTE_ALREADY_ANSWERED: someone answered first; ANSWERED, marked so", async () => {
    const h = await sent([{ status: 422, body: '{"code":"DISPUTE_ALREADY_ANSWERED"}' }]);
    await h.engine.runDisputeAnswer({ clientId: TENANT, disputeId: DISPUTE_ID }, FIRST);
    expect(disputeRow(h)).toMatchObject({ status: "ANSWERED", answerFailure: "ALREADY_ANSWERED" });
  });

  it("400 INVALID_AMOUNT: back to OPEN with the code, so the person answers again", async () => {
    const h = await sent([{ status: 400, body: '{"code":"INVALID_AMOUNT"}' }]);
    await h.engine.runDisputeAnswer({ clientId: TENANT, disputeId: DISPUTE_ID }, FIRST);
    expect(disputeRow(h)).toMatchObject({ status: "OPEN", answerFailure: "INVALID_AMOUNT", answer: null });
  });

  it("404 DISPUTE_NOT_FOUND: OPEN with NOT_FOUND", async () => {
    const h = await sent([{ status: 404, body: '{"code":"DISPUTE_NOT_FOUND"}' }]);
    await h.engine.runDisputeAnswer({ clientId: TENANT, disputeId: DISPUTE_ID }, FIRST);
    expect(disputeRow(h)).toMatchObject({ status: "OPEN", answerFailure: "NOT_FOUND" });
  });

  it("5xx: retried while attempts remain; the last one gives it back OPEN, UNREACHABLE", async () => {
    const h = await sent([{ status: 503, body: "down" }, { status: 503, body: "down" }]);
    await expect(h.engine.runDisputeAnswer({ clientId: TENANT, disputeId: DISPUTE_ID }, FIRST)).rejects.toBeInstanceOf(
      DisputeAnswerRetryError,
    );
    expect(disputeRow(h)).toMatchObject({ status: "SENDING" });
    await h.engine.runDisputeAnswer({ clientId: TENANT, disputeId: DISPUTE_ID }, LAST);
    expect(disputeRow(h)).toMatchObject({ status: "OPEN", answerFailure: "UNREACHABLE" });
  });

  it("a run for a dispute no longer SENDING calls nobody", async () => {
    const h = await sent([{ status: 202, body: "" }]);
    await h.engine.runDisputeAnswer({ clientId: TENANT, disputeId: DISPUTE_ID }, FIRST);
    const calls = h.http.requests.length;
    expect(await h.engine.runDisputeAnswer({ clientId: TENANT, disputeId: DISPUTE_ID }, FIRST)).toMatchObject({ kind: "skipped" });
    expect(h.http.requests).toHaveLength(calls);
  });
});

describe("D12–D14: the board's read, other marketplaces, the sweep", () => {
  it("D12 the board reads every dispute still open or waiting, and those settled since the shift began", async () => {
    const h = createHarness();
    const orderId = await disputed(h);
    await deliverIfood(h, ifoodSettlement("ext-1", "REJECTED"));

    expect(await h.engine.disputes({ clientId: TENANT, settledSince: new Date("2026-11-11T12:00:00.000Z") })).toHaveLength(1);
    expect(await h.engine.disputes({ clientId: TENANT, settledSince: new Date("2026-11-11T12:30:00.000Z") })).toEqual([]);
    expect((await h.engine.disputes({ clientId: TENANT, orderIds: [orderId] }))[0]?.status).toBe("SETTLED");
  });

  it("D13 a marketplace with no disputes says so; an answer on it is UNSUPPORTED", async () => {
    const ifood = createIfoodAdapter({ copy: IFOOD_ADAPTER_COPY_EN_US });
    const ninetyNine = createNinetyNineFoodAdapter({
      copy: NINETY_NINE_FOOD_ADAPTER_COPY_EN_US,
      apiBaseUrl: { SANDBOX: "https://sandbox.example", PRODUCTION: "https://api.example" },
      portalUrl: "https://portal.example",
    });
    expect(ifood.capabilities.disputes).toBe(true);
    expect(ninetyNine.capabilities.disputes).toBeUndefined();
    expect(ninetyNine.disputes).toBeUndefined();

    const h = createHarness();
    await disputed(h);
    const row = disputeRow(h);
    if (row) row.provider = "NINETY_NINE_FOOD";
    expect(await h.engine.answerDispute({ clientId: TENANT, disputeId: DISPUTE_ID, answer: { kind: "ACCEPT" } })).toEqual({
      kind: "refused",
      code: "UNSUPPORTED",
    });
  });

  it("D14 an answer still SENDING after 10 minutes is queued again; after a day it goes back OPEN", async () => {
    const h = createHarness({ queueDown: true });
    await disputed(h);
    await h.engine.answerDispute({ clientId: TENANT, disputeId: DISPUTE_ID, answer: { kind: "ACCEPT" } });

    h.setNow(new Date("2026-11-11T12:11:00.000Z"));
    await h.engine.sweepOutbound();
    expect(h.enqueued.filter((job) => job.name === "marketplace.dispute-answer")).toHaveLength(2);

    h.setNow(new Date("2026-11-12T12:01:00.000Z"));
    await h.engine.sweepOutbound();
    expect(disputeRow(h)).toMatchObject({ status: "OPEN", answerFailure: "UNREACHABLE" });
  });
});

describe("round 1 (code review): the order an answer names, and a cap that cannot be read", () => {
  it("B2: an answer naming another order is NOT_FOUND, with nothing claimed and nothing queued", async () => {
    const h = createHarness();
    await disputed(h);

    const result = await h.engine.answerDispute({ clientId: TENANT, disputeId: DISPUTE_ID, orderId: "another-order", answer: { kind: "ACCEPT" } });

    expect(result).toEqual({ kind: "refused", code: "NOT_FOUND" });
    expect(disputeRow(h)).toMatchObject({ status: "OPEN", answer: null });
    expect(answerJobs(h)).toHaveLength(0);
  });

  it("an answer naming its own order is claimed as before", async () => {
    const h = createHarness();
    const orderId = await disputed(h);
    expect(await h.engine.answerDispute({ clientId: TENANT, disputeId: DISPUTE_ID, orderId, answer: { kind: "ACCEPT" } })).toMatchObject({ kind: "queued" });
  });

  it("NB3: a refund alternative whose stated maxAmount is not whole cents is not offered", async () => {
    const h = createHarness();
    const orderId = await disputed(h, {
      alternatives: [{ id: "alt-refund", type: "REFUND", metadata: { maxAmount: { value: "14.90", currency: "BRL" } } }],
    });
    const [view] = await h.engine.disputes({ clientId: TENANT, orderIds: [orderId] });
    expect(view?.alternatives).toEqual([]);
  });
});
