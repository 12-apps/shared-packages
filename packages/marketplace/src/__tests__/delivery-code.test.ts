import { describe, expect, it } from "vitest";

import { TENANT, createHarness, deliverIfood, ifoodEvent, ifoodPlaced, scriptedHttp, type Harness } from "./harness";

/* eslint-disable test-flakiness/no-test-isolation --
   Every case builds its OWN harness inside the case; its engine, database and
   queue are local to it. */

/**
 * FUT-6167: the customer's delivery code. iFood asks for it
 * (DELIVERY_DROP_CODE_REQUESTED); the host stores that; the courier's close
 * checks the typed code with `verifyDeliveryCode`, which never throws.
 */

const TOKEN = { status: 200, body: JSON.stringify({ accessToken: "tok-l", expiresIn: 3600 }) };
const LOGISTICS_APP = { clientId: "logistics-app", clientSecret: "l-secret", webhookSecret: null };

type Answer = { status: number; body: string };

function iFood(answer: Answer | (() => Answer) = { status: 200, body: JSON.stringify({ success: true }) }) {
  return scriptedHttp((request) => (request.url.endsWith("/token") ? TOKEN : typeof answer === "function" ? answer() : answer));
}

function harness(options: { http?: ReturnType<typeof scriptedHttp>; app?: boolean; requested?: string[] } = {}): Harness {
  return createHarness({
    http: options.http ?? iFood(),
    ...(options.app === false ? {} : { logisticsCredentials: () => LOGISTICS_APP }),
    ...(options.requested ? { onDeliveryCodeRequested: (orderId: string) => void options.requested!.push(orderId) } : {}),
  });
}

async function placedOrder(h: Harness): Promise<string> {
  await h.connect();
  const outcome = await deliverIfood(h, ifoodPlaced("ext-1"));
  if (outcome.kind !== "ingested") throw new Error(outcome.kind);
  return outcome.orderId;
}

async function acceptedOrder(h: Harness, deliveredBy: "MERCHANT" | "MARKETPLACE" = "MERCHANT"): Promise<string> {
  const orderId = await placedOrder(h);
  await h.engine.decide({ clientId: TENANT, orderId, decision: "ACCEPT" });
  h.patchAcceptance(orderId, { deliveredBy, confirmedAt: h.clock.at });
  return orderId;
}

const inboxRow = (h: Harness, eventId: string) => h.memory.tables.marketplaceInboxEvent.rows.find((row) => row.eventId === eventId);

describe("the delivery-code request", () => {
  it("normalizes DDCR and its full code, and nothing else", () => {
    const h = createHarness();
    const requested = (code: string) => h.engine.normalize("IFOOD", ifoodEvent("ext-1", code))?.deliveryCodeRequested === true;

    expect(requested("DDCR")).toBe(true);
    expect(requested("DELIVERY_DROP_CODE_REQUESTED")).toBe(true);
    for (const code of ["PLC", "CFM", "DSP", "CON", "CAN"]) expect(requested(code)).toBe(false);
  });

  it("tells the host for an ACCEPTED order, settles the event and publishes", async () => {
    const requested: string[] = [];
    const h = harness({ requested });
    const orderId = await acceptedOrder(h);

    const outcome = await deliverIfood(h, ifoodEvent("ext-1", "DELIVERY_DROP_CODE_REQUESTED"));

    expect(outcome).toEqual({ kind: "deliveryCodeRequested", orderId });
    expect(requested).toEqual([orderId]);
    expect(inboxRow(h, "evt-ext-1-DELIVERY_DROP_CODE_REQUESTED")).toMatchObject({ status: "PROCESSED" });
    expect(h.published).toContain(TENANT);
  });

  it("defers a request that arrives before its order", async () => {
    const requested: string[] = [];
    const h = harness({ requested });
    await h.connect();

    const outcome = await deliverIfood(h, ifoodEvent("ext-9", "DDCR"));

    expect(outcome).toMatchObject({ kind: "ignored", reason: "delivery code request before its order" });
    expect(requested).toEqual([]);
    expect(inboxRow(h, "evt-ext-9-DDCR")?.status).not.toBe("PROCESSED");
  });

  it("ignores it for an order not ACCEPTED here", async () => {
    const requested: string[] = [];
    const h = harness({ requested });
    await placedOrder(h);

    const outcome = await deliverIfood(h, ifoodEvent("ext-1", "DDCR"));

    expect(outcome).toMatchObject({ kind: "ignored", reason: "the order is AWAITING, not ACCEPTED" });
    expect(requested).toEqual([]);
    expect(inboxRow(h, "evt-ext-1-DDCR")).toMatchObject({ status: "IGNORED" });
  });

  it("is not claimed by the delivery-code step when the host binds no hook", async () => {
    const h = harness();
    await acceptedOrder(h);

    const outcome = await deliverIfood(h, ifoodEvent("ext-1", "DDCR"));

    expect(outcome.kind).not.toBe("deliveryCodeRequested");
  });
});

describe("verifyDeliveryCode", () => {
  const verify = (h: Harness, orderId: string, code = "1234") => h.engine.verifyDeliveryCode({ clientId: TENANT, orderId, code });

  it("VERIFIED: posts the code to iFood's Logistics module on the Logistics app", async () => {
    const http = iFood();
    const h = harness({ http });
    const orderId = await acceptedOrder(h);

    expect(await verify(h, orderId)).toEqual({ kind: "VERIFIED" });
    const call = http.requests.find((r) => r.url.endsWith("/verifyDeliveryCode"));
    expect(call?.url).toContain("/logistics/v1.0/orders/ext-1/");
    expect(JSON.parse(String(call?.body))).toEqual({ code: "1234" });
  });

  it("WRONG_CODE on iFood's 422, NOT_REQUESTED on its 412", async () => {
    let answer: Answer = { status: 422, body: "{}" };
    const h = harness({ http: iFood(() => answer) });
    const orderId = await acceptedOrder(h);

    expect(await verify(h, orderId)).toEqual({ kind: "WRONG_CODE" });
    answer = { status: 412, body: "{}" };
    expect(await verify(h, orderId)).toEqual({ kind: "NOT_REQUESTED" });
  });

  it("UNAVAILABLE, never a throw, when iFood fails or nothing can be checked", async () => {
    const h = harness({ http: iFood({ status: 503, body: "" }) });
    const orderId = await acceptedOrder(h);
    expect((await verify(h, orderId)).kind).toBe("UNAVAILABLE");

    expect(await verify(h, "no-such-order")).toEqual({ kind: "UNAVAILABLE", reason: "no marketplace order" });

    const noApp = harness({ app: false });
    const noAppOrder = await acceptedOrder(noApp);
    expect(await verify(noApp, noAppOrder)).toEqual({ kind: "UNAVAILABLE", reason: "no Logistics app credentials are configured" });

    const theirs = harness();
    const theirOrder = await acceptedOrder(theirs, "MARKETPLACE");
    expect(await verify(theirs, theirOrder)).toEqual({ kind: "UNAVAILABLE", reason: "the store does not carry this order" });
  });

  it("UNAVAILABLE when the transport throws, and the code is never logged", async () => {
    const http = scriptedHttp((request) => {
      if (request.url.endsWith("/token")) return TOKEN;
      throw new Error("socket hang up");
    });
    const h = harness({ http });
    const orderId = await acceptedOrder(h);

    expect((await verify(h, orderId, "9876")).kind).toBe("UNAVAILABLE");
    expect(JSON.stringify(h.logged)).not.toContain("9876");
  });
});
