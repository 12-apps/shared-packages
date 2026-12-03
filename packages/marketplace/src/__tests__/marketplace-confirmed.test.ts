import { describe, expect, it } from "vitest";

import { MARKETPLACE_CANCELLATION_REASONS_JOB, type CancellationReasonsJobPayload } from "../core/order-reasons";
import type { MarketplaceAdmissionResult } from "../core/ports";
import { TENANT, createHarness, deliverIfood, ifoodEvent, ifoodPlaced, scriptedHttp, type Harness } from "./harness";

/* eslint-disable test-flakiness/no-test-isolation --
   Every case builds its OWN harness (`createHarness`) inside the case, and its
   engine, database and queue are local to it: the rule reads a call on that
   local (`h.setNow(...)`, `h.patchAcceptance(...)`) as a write to shared state. */

/**
 * FUT-5653, ADOPTING.md §12 cases C1-C7: an order the store accepted on the
 * marketplace's own app (iFood's tablet, CFM) is accepted here through the SAME
 * admit as an aceite on the Quadro (the stock ask), with no confirm sent back,
 * and is never expired by our clock afterwards. Any other state: ignored.
 */

const HOUR = 60 * 60_000;
const TOKEN = { status: 200, body: JSON.stringify({ accessToken: "tok-1", expiresIn: 3600 }) };

const STOCK_ASK: MarketplaceAdmissionResult = { admitted: false, code: "MARKETPLACE_STOCK_ASK", message: "short" };

async function awaitingOrder(h: Harness): Promise<string> {
  await h.connect();
  const outcome = await deliverIfood(h, ifoodPlaced("ext-1"));
  if (outcome.kind !== "ingested") throw new Error(outcome.kind);
  return outcome.orderId;
}

function confirms(h: Harness): unknown[] {
  return h.enqueued.filter((job) => job.payload.action === "confirm");
}

function inboxRow(h: Harness, eventId: string): Record<string, unknown> | undefined {
  return h.memory.tables.marketplaceInboxEvent.rows.find((row) => row.eventId === eventId);
}

/** Run the `marketplace.cancellation-reasons` job the ingest queued for this order; false when none was queued. */
async function runQueuedReasonsJob(h: Harness, orderId: string): Promise<boolean> {
  const job = h.conformityJobs.find(
    (entry) => entry.name === MARKETPLACE_CANCELLATION_REASONS_JOB && (entry.payload as CancellationReasonsJobPayload).orderId === orderId,
  );
  if (!job) return false;
  // The last attempt: with no reasons scripted, the read falls back to the static list instead of retrying.
  await h.engine.runCancellationReasons(job.payload as CancellationReasonsJobPayload, { attempt: 3, maxAttempts: 3 });
  return true;
}

describe("an iFood CFM is the marketplace's own acceptance", () => {
  it("[C0] CFM and CONFIRMED normalize as marketplaceConfirmed, and nothing else does", () => {
    const h = createHarness();
    const confirmed = (code: string) => h.engine.normalize("IFOOD", ifoodEvent("ext-1", code))?.marketplaceConfirmed === true;

    expect(confirmed("CFM")).toBe(true);
    expect(confirmed("CONFIRMED")).toBe(true);
    for (const code of ["PLC", "CAN", "DSP", "CON", "RTP", "CARF"]) expect(confirmed(code)).toBe(false);
  });
});

describe("CFM on an order AWAITING here", () => {
  it("[C1] claims it as accepted through the host's admit (the stock ask), sends no confirm, tells onAccepted", async () => {
    const h = createHarness();
    const orderId = await awaitingOrder(h);

    const outcome = await deliverIfood(h, ifoodEvent("ext-1", "CFM"));

    expect(outcome).toEqual({ kind: "confirmedByMarketplace", orderId, accepted: true });
    expect(h.admitted).toEqual([expect.objectContaining({ clientId: TENANT, orderId, decision: "ACCEPT", admission: {} })]);
    expect(h.acceptance(orderId)).toMatchObject({ status: "ACCEPTED", confirmedAt: h.clock.at, acknowledgedAt: h.clock.at });
    expect(confirms(h)).toEqual([]);
    expect(h.accepted).toEqual([orderId]);
    expect(inboxRow(h, "evt-ext-1-CFM")).toMatchObject({ status: "PROCESSED" });
    expect(h.published).toContain(TENANT);
  });

  it("[C2] a refused admit leaves it AWAITING for a person, stamped confirmed: never expired, and the later aceite sends no confirm", async () => {
    let answer: MarketplaceAdmissionResult = STOCK_ASK;
    const h = createHarness({ admit: async () => answer });
    const orderId = await awaitingOrder(h);

    const outcome = await deliverIfood(h, ifoodEvent("ext-1", "CFM"));

    expect(outcome).toEqual({
      kind: "confirmedByMarketplace",
      orderId,
      accepted: false,
      refusal: { code: "MARKETPLACE_STOCK_ASK", message: "short" },
    });
    expect(h.acceptance(orderId)).toMatchObject({ status: "AWAITING", confirmedAt: h.clock.at });
    expect(h.accepted).toEqual([]);

    h.setNow(new Date(h.clock.at.getTime() + HOUR));
    expect(await h.engine.expireLapsed()).toEqual({ expired: 0, tenants: 0 });
    expect(h.refused).toEqual([]);
    expect(h.acceptance(orderId)?.status).toBe("AWAITING");

    answer = { admitted: true };
    expect(await h.engine.decide({ clientId: TENANT, orderId, decision: "ACCEPT", admission: { admitStockPastZero: true } })).toMatchObject({
      kind: "decided",
      status: "ACCEPTED",
    });
    const confirm = await h.engine.runOutbound({ clientId: TENANT, orderId, action: "confirm" }, { attempt: 1, maxAttempts: 3 });
    expect(confirm).toEqual({ kind: "skipped", reason: "the confirm is already stamped" });
    expect(h.http.requests).toHaveLength(0);
  });

  it("[C3] once accepted by CFM, the clock never expires it", async () => {
    const h = createHarness();
    const orderId = await awaitingOrder(h);
    await deliverIfood(h, ifoodEvent("ext-1", "CFM"));

    h.setNow(new Date(h.clock.at.getTime() + HOUR));
    expect(await h.engine.expireLapsed()).toEqual({ expired: 0, tenants: 0 });
    expect(h.acceptance(orderId)?.status).toBe("ACCEPTED");
  });

  it("[C6] a cancellation request standing: no claim, no admit; stamped confirmed so the clock leaves it to the request", async () => {
    const h = createHarness();
    const orderId = await awaitingOrder(h);
    h.patchAcceptance(orderId, { cancellationStatus: "PENDING", cancellationRequestedAt: h.clock.at });

    const outcome = await deliverIfood(h, ifoodEvent("ext-1", "CFM"));

    expect(outcome).toMatchObject({ kind: "confirmedByMarketplace", orderId, accepted: false });
    expect(h.admitted).toEqual([]);
    expect(h.acceptance(orderId)).toMatchObject({ status: "AWAITING", cancellationStatus: "PENDING", confirmedAt: h.clock.at });
  });
});

describe("CFM in any other state: ignored, as on main", () => {
  it("[C4] an ACCEPTED order whose confirm is stamped (our own confirm's echo) is left exactly as it was", async () => {
    const h = createHarness();
    const orderId = await awaitingOrder(h);
    await h.engine.decide({ clientId: TENANT, orderId, decision: "ACCEPT" });
    h.patchAcceptance(orderId, { confirmedAt: new Date(h.clock.at.getTime() - 1000) });
    const before = { ...h.acceptance(orderId) };

    const outcome = await deliverIfood(h, ifoodEvent("ext-1", "CFM"));

    expect(outcome.kind).toBe("ignored");
    expect(h.acceptance(orderId)).toEqual(before);
    expect(h.admitted).toHaveLength(1);
    expect(h.accepted).toEqual([orderId]);
  });

  it("[C9] an ACCEPTED order whose confirm is still owed is stamped confirmed: the queued confirm is not sent twice", async () => {
    const h = createHarness();
    const orderId = await awaitingOrder(h);
    // A person's aceite on the Quadro raced the tablet's: the claim is ours, the confirm queued, not sent.
    await h.engine.decide({ clientId: TENANT, orderId, decision: "ACCEPT" });

    const outcome = await deliverIfood(h, ifoodEvent("ext-1", "CFM"));

    expect(outcome).toEqual({ kind: "confirmedByMarketplace", orderId, accepted: true });
    expect(h.acceptance(orderId)).toMatchObject({ status: "ACCEPTED", confirmedAt: h.clock.at, confirmFailedAt: null });
    expect(h.accepted).toEqual([orderId]);
    const confirm = await h.engine.runOutbound({ clientId: TENANT, orderId, action: "confirm" }, { attempt: 1, maxAttempts: 3 });
    expect(confirm).toEqual({ kind: "skipped", reason: "the confirm is already stamped" });
    expect(h.http.requests).toHaveLength(0);
  });

  it("[C9] an ACCEPTED order whose duplicate confirm was refused is stamped confirmed, its failure cleared: its steps go out", async () => {
    const h = createHarness({ statusHolds: () => true, http: scriptedHttp((r) => (r.url.endsWith("/token") ? TOKEN : { status: 202, body: "" })) });
    const orderId = await awaitingOrder(h);
    // The tablet confirmed, a person's aceite claimed it here, our confirm got a 4xx before the CFM landed.
    await h.engine.decide({ clientId: TENANT, orderId, decision: "ACCEPT" });
    h.patchAcceptance(orderId, { confirmFailedAt: h.clock.at, deliveredBy: "MARKETPLACE" });

    const outcome = await deliverIfood(h, ifoodEvent("ext-1", "CFM"));

    expect(outcome).toEqual({ kind: "confirmedByMarketplace", orderId, accepted: true });
    expect(h.acceptance(orderId)).toMatchObject({ confirmedAt: h.clock.at, confirmFailedAt: null });
    expect((await h.engine.orderStates(TENANT, [orderId])).get(orderId)).toMatchObject({ confirmFailedAt: null });
    const ready = await h.engine.runOutbound({ clientId: TENANT, orderId, action: "status", step: "READY", claimKey: "k" }, { attempt: 1, maxAttempts: 3 });
    expect(ready).toEqual({ kind: "done", action: "status" });
  });

  it.each(["REJECTED", "EXPIRED"])("[C4] a %s order is not revived", async (status) => {
    const h = createHarness();
    const orderId = await awaitingOrder(h);
    h.patchAcceptance(orderId, { status });

    const outcome = await deliverIfood(h, ifoodEvent("ext-1", "CFM"));

    expect(outcome.kind).toBe("ignored");
    expect(h.acceptance(orderId)).toMatchObject({ status, confirmedAt: null });
    expect(h.admitted).toEqual([]);
    expect(h.accepted).toEqual([]);
  });
});

describe("CFM before its order", () => {
  it("[C5] is deferred PENDING, and applied by the cancellation-reasons job queued after the ingest", async () => {
    const h = createHarness();
    await h.connect();

    const early = await deliverIfood(h, ifoodEvent("ext-1", "CFM"));
    expect(early.kind).toBe("ignored");
    expect(inboxRow(h, "evt-ext-1-CFM")).toMatchObject({ status: "PENDING" });

    const placed = await deliverIfood(h, ifoodPlaced("ext-1"));
    if (placed.kind !== "ingested") throw new Error(placed.kind);
    // The ingest itself leaves it deferred (FUT-5984: no inbox read on the ingest's path).
    expect(h.acceptance(placed.orderId)).toMatchObject({ status: "AWAITING" });
    expect(inboxRow(h, "evt-ext-1-CFM")).toMatchObject({ status: "PENDING" });

    expect(await runQueuedReasonsJob(h, placed.orderId)).toBe(true);

    expect(h.acceptance(placed.orderId)).toMatchObject({ status: "ACCEPTED", confirmedAt: h.clock.at });
    expect(h.accepted).toEqual([placed.orderId]);
    expect(confirms(h)).toEqual([]);
    expect(inboxRow(h, "evt-ext-1-CFM")).toMatchObject({ status: "PROCESSED" });
  });

  it("[C7] a deferred CFM still waiting when the clock runs out is applied by the expiry sweep instead of expiring the order", async () => {
    const h = createHarness();
    const orderId = await awaitingOrder(h);
    await h.seedInbox({
      clientId: TENANT,
      provider: "IFOOD",
      eventId: "evt-late-cfm",
      eventType: "CFM",
      externalOrderId: "ext-1",
      payload: ifoodEvent("ext-1", "CFM", "evt-late-cfm"),
      status: "PENDING",
      error: "confirmed before its order",
      attempts: 1,
      receivedAt: h.clock.at,
    });

    h.setNow(new Date(h.clock.at.getTime() + HOUR));
    const swept = await h.engine.expireLapsed();

    expect(swept).toEqual({ expired: 0, tenants: 0 });
    expect(h.refused).toEqual([]);
    expect(h.acceptance(orderId)).toMatchObject({ status: "ACCEPTED" });
    expect(inboxRow(h, "evt-late-cfm")).toMatchObject({ status: "PROCESSED" });
  });

  it("[C8] an order with no CFM still expires, exactly as on main", async () => {
    const h = createHarness();
    const orderId = await awaitingOrder(h);

    h.setNow(new Date(h.clock.at.getTime() + HOUR));
    expect(await h.engine.expireLapsed()).toEqual({ expired: 1, tenants: 1 });
    expect(h.refused).toEqual([{ orderId, reason: "EXPIRED" }]);
  });
});
