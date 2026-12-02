import { describe, expect, it } from "vitest";

import type { StatusStep } from "../core/adapter";
import { OutboundRetryError } from "../core/outbound";
import type { OutboundJobPayload } from "../core/outbound-queue";
import { TENANT, createHarness, deliverIfood, ifoodPlaced, scriptedHttp, type Harness } from "./harness";

/* eslint-disable test-flakiness/no-test-isolation --
   Every case builds its OWN harness (`createHarness`) inside the case, and its
   engine, database and queue are local to it: the rule reads a call on that
   local (`h.patchAcceptance(...)`, `h.seedStatus(...)`) as a write to shared state. */

/**
 * ADOPTING.md §12, the status job:
 * - S1-S4 (FUT-5673 item 1): a step is never told before the marketplace took
 *   the store's confirm (`confirmedAt`): retried while it is owed, skipped once
 *   the confirm failed;
 * - D1-D5 (FUT-5984 gap 2): an iFood merchant bag's READY sends `readyToPickup`,
 *   and its dispatch goes strictly after it.
 */

const TOKEN = { status: 200, body: JSON.stringify({ accessToken: "tok-1", expiresIn: 3600 }) };
const FIRST = { attempt: 1, maxAttempts: 3 };
const LAST = { attempt: 3, maxAttempts: 3 };
const API = "https://merchant-api.ifood.com.br/order/v1.0/orders/ext-1";

function ok() {
  return scriptedHttp((request) => (request.url.endsWith("/token") ? TOKEN : { status: 202, body: "" }));
}

const job = (orderId: string, step: StatusStep, claimKey = "k1"): OutboundJobPayload => ({
  clientId: TENANT,
  orderId,
  action: "status",
  step,
  claimKey,
});

/** An accepted order; `confirmed` stamps what the confirm job would have stamped. */
async function acceptedOrder(h: Harness, deliveredBy: "MERCHANT" | "MARKETPLACE" | null, confirmed = true): Promise<string> {
  await h.connect();
  const outcome = await deliverIfood(h, ifoodPlaced("ext-1"));
  if (outcome.kind !== "ingested") throw new Error(outcome.kind);
  await h.engine.decide({ clientId: TENANT, orderId: outcome.orderId, decision: "ACCEPT" });
  h.patchAcceptance(outcome.orderId, { deliveredBy, ...(confirmed ? { confirmedAt: h.clock.at } : {}) });
  return outcome.orderId;
}

function calls(http: ReturnType<typeof scriptedHttp>): string[] {
  return http.requests.filter((r) => !r.url.endsWith("/token")).map((r) => `${r.method} ${r.url}`);
}

function statusRows(h: Harness): Record<string, unknown>[] {
  return h.memory.tables.marketplaceStatusUpdate.rows;
}

describe("FUT-5673: the status job waits for the marketplace to take the confirm", () => {
  it("[S1] confirm still owed: retried, no row, no call", async () => {
    const http = ok();
    const h = createHarness({ http, statusHolds: () => true });
    const orderId = await acceptedOrder(h, "MARKETPLACE", false);

    await expect(h.engine.runOutbound(job(orderId, "READY"), FIRST)).rejects.toBeInstanceOf(OutboundRetryError);
    expect(http.requests).toHaveLength(0);
    expect(statusRows(h)).toHaveLength(0);
  });

  it("[S2] the confirm failed: skipped, no row, no call", async () => {
    const http = ok();
    const h = createHarness({ http, statusHolds: () => true });
    const orderId = await acceptedOrder(h, "MARKETPLACE", false);
    h.patchAcceptance(orderId, { confirmFailedAt: h.clock.at });

    const outcome = await h.engine.runOutbound(job(orderId, "READY"), FIRST);

    expect(outcome).toEqual({ kind: "skipped", reason: "the marketplace never took the store's confirm" });
    expect(http.requests).toHaveLength(0);
    expect(statusRows(h)).toHaveLength(0);
  });

  it("[S3] still owed on the last attempt: skipped, never sent before the confirm", async () => {
    const http = ok();
    const h = createHarness({ http, statusHolds: () => true });
    const orderId = await acceptedOrder(h, "MARKETPLACE", false);

    const outcome = await h.engine.runOutbound(job(orderId, "READY"), LAST);

    expect(outcome).toEqual({ kind: "skipped", reason: "the store's confirm has not reached the marketplace" });
    expect(http.requests).toHaveLength(0);
  });

  it("[S4] the confirm taken: the step is sent", async () => {
    const http = ok();
    const h = createHarness({ http, statusHolds: () => true });
    const orderId = await acceptedOrder(h, "MARKETPLACE");

    expect(await h.engine.runOutbound(job(orderId, "READY"), FIRST)).toEqual({ kind: "done", action: "status" });
    expect(calls(http)).toEqual([`POST ${API}/readyToPickup`]);
  });
});

describe("FUT-5984 gap 2: an iFood merchant bag is made ready before it is dispatched", () => {
  it("[D1] READY of a merchant bag sends readyToPickup and stamps SENT", async () => {
    const http = ok();
    const h = createHarness({ http, statusHolds: () => true });
    const orderId = await acceptedOrder(h, "MERCHANT");

    expect(await h.engine.runOutbound(job(orderId, "READY"), FIRST)).toEqual({ kind: "done", action: "status" });
    expect(calls(http)).toEqual([`POST ${API}/readyToPickup`]);
    expect(statusRows(h)).toEqual([expect.objectContaining({ step: "READY", source: "STORE", state: "SENT" })]);
  });

  it("[D2] a dispatch with no READY told sends readyToPickup first, then dispatch", async () => {
    const http = ok();
    const h = createHarness({ http, statusHolds: () => true });
    const orderId = await acceptedOrder(h, "MERCHANT");

    expect(await h.engine.runOutbound(job(orderId, "DISPATCHED"), FIRST)).toEqual({ kind: "done", action: "status" });
    expect(calls(http)).toEqual([`POST ${API}/readyToPickup`, `POST ${API}/dispatch`]);
    // The order is the calls'; each step has its own row, both SENT.
    expect(statusRows(h).map((row) => `${String(row.step)}:${String(row.state)}`).sort()).toEqual(["DISPATCHED:SENT", "READY:SENT"]);
  });

  it("[D3] READY still being sent by another run: the dispatch waits (retried), nothing sent", async () => {
    const http = ok();
    const h = createHarness({ http, statusHolds: () => true });
    const orderId = await acceptedOrder(h, "MERCHANT");
    await h.seedStatus({ orderId, step: "READY", source: "STORE", state: "SENDING", claimKey: "another" });

    await expect(h.engine.runOutbound(job(orderId, "DISPATCHED"), FIRST)).rejects.toBeInstanceOf(OutboundRetryError);
    expect(http.requests).toHaveLength(0);
  });

  it("[D4] READY already SENT: only the dispatch goes", async () => {
    const http = ok();
    const h = createHarness({ http, statusHolds: () => true });
    const orderId = await acceptedOrder(h, "MERCHANT");
    await h.seedStatus({ orderId, step: "READY", source: "STORE", state: "SENT" });

    expect((await h.engine.runOutbound(job(orderId, "DISPATCHED"), FIRST)).kind).toBe("done");
    expect(calls(http)).toEqual([`POST ${API}/dispatch`]);
  });

  it("[D5] a fleet bag's dispatch is still never sent (iFood's courier dispatches it)", async () => {
    const http = ok();
    const h = createHarness({ http, statusHolds: () => true });
    const orderId = await acceptedOrder(h, "MARKETPLACE");

    expect((await h.engine.runOutbound(job(orderId, "DISPATCHED"), FIRST)).kind).toBe("skipped");
    expect(http.requests).toHaveLength(0);
  });
});
