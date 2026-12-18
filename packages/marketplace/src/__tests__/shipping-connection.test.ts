import { describe, expect, it } from "vitest";

import type { MarketplaceHttpRequest, MarketplaceHttpResponse } from "../core/adapter";
import type { MarketplaceShippingModule, ShippingEventAnswer, ShippingEventDelivery } from "../core/shipping";
import { IFOOD_SHIPPING, type IfoodShippingCalls } from "../ifood/shipping-calls";
import type { IfoodShippingAddress } from "../ifood/shipping-address";
import { TENANT, createHarness, deliverIfood, ifoodEvent, ifoodPlaced, scriptedHttp, type Harness } from "./harness";

/* eslint-disable test-flakiness/no-test-isolation --
   Every case builds its OWN harness inside the case; its engine, database and
   queue are local to it. */
/* eslint-disable test-flakiness/no-database-operations --
   The row edits below write the harness's OWN in-memory fake, built per case. */

/**
 * FUT-6430: iFood's Shipping calls on a store's own connection. The host asks
 * `engine.shipping(clientId, provider, IFOOD_SHIPPING)` and gets the calls
 * bound to the store's merchant id, credentials and token, or why not.
 * FUT-6431: a Shipping event is offered to the host's port first.
 */

const API = "https://merchant-api.ifood.com.br/shipping/v1.0";
const KEY = "pedido-1:op";
const ADDRESS: IfoodShippingAddress = {
  postalCode: "01310-100",
  streetNumber: "100",
  streetName: "Avenida Paulista",
  neighborhood: "Bela Vista",
  city: "São Paulo",
  state: "SP",
  country: "BR",
  latitude: -23.5505,
  longitude: -46.6333,
};

function iFood(answer: (request: MarketplaceHttpRequest) => MarketplaceHttpResponse = () => ({ status: 202, body: "" })) {
  return scriptedHttp((request) =>
    request.url.endsWith("/oauth/token") ? { status: 200, body: JSON.stringify({ accessToken: "store-tok", expiresIn: 21600 }) } : answer(request),
  );
}

const shippingCalls = (http: ReturnType<typeof scriptedHttp>) => http.requests.filter((r) => r.url.startsWith(API));
const integrationRow = (h: Harness) => h.memory.tables.marketplaceIntegration.rows.find((row) => row.clientId === TENANT)!;

async function opened(h: Harness): Promise<IfoodShippingCalls> {
  const shipping = await h.engine.shipping(TENANT, "IFOOD", IFOOD_SHIPPING);
  if (typeof shipping === "string") throw new Error(shipping);
  return shipping;
}

describe("engine.shipping: why there are no calls", () => {
  it("refuses a marketplace with no Shipping module, and a module that is not the marketplace's", async () => {
    const http = iFood();
    const h = createHarness({ http });
    await h.connect();
    const foreign: MarketplaceShippingModule<{ leak: () => unknown }> = { bind: (connection) => ({ leak: () => connection.context() }) };

    expect(await h.engine.shipping(TENANT, "RAPPI", IFOOD_SHIPPING)).toBe("RAPPI has no Shipping module");
    expect(await h.engine.shipping(TENANT, "IFOOD", foreign)).toBe("the Shipping module given is not IFOOD's");
    expect(http.requests).toEqual([]);
  });

  it("refuses a store with no connection, and one whose connection is archived", async () => {
    const h = createHarness({ http: iFood() });
    expect(await h.engine.shipping(TENANT, "IFOOD", IFOOD_SHIPPING)).toBe("the store has no live IFOOD connection");

    await h.connect();
    integrationRow(h).archivedAt = new Date("2026-11-10T00:00:00.000Z");
    expect(await h.engine.shipping(TENANT, "IFOOD", IFOOD_SHIPPING)).toBe("the store has no live IFOOD connection");
  });

  it("refuses a connection with no credentials on file", async () => {
    const h = createHarness({ http: iFood() });
    await h.connect();
    integrationRow(h).credentials = "";

    expect(await h.engine.shipping(TENANT, "IFOOD", IFOOD_SHIPPING)).toBe("no credentials on file");
  });

  it("refuses credentials that do not open, naming why", async () => {
    const h = createHarness({ http: iFood() });
    await h.connect();
    integrationRow(h).credentials = "rotated-key-blob";

    expect(await h.engine.shipping(TENANT, "IFOOD", IFOOD_SHIPPING)).toBe("credentials do not open: does not open");
  });
});

describe("engine.shipping: the calls on a valid connection", () => {
  it("quotes a door on the store's merchant id with the store's own token", async () => {
    const http = iFood(() => ({ status: 400, body: JSON.stringify({ code: "ServiceAreaMismatch" }) }));
    const h = createHarness({ http });
    await h.connect();
    const shipping = await opened(h);

    expect(shipping.merchantId).toBe("merchant-IFOOD");
    expect(await shipping.quoteForAddress({ latitude: -23.5, longitude: -46.6 })).toMatchObject({ kind: "unavailable", code: "ServiceAreaMismatch" });
    const [call] = shippingCalls(http);
    const url = new URL(call?.url ?? "");
    expect(url.pathname).toBe("/shipping/v1.0/merchants/merchant-IFOOD/deliveryAvailabilities");
    expect(Object.fromEntries(url.searchParams)).toEqual({ latitude: "-23.5", longitude: "-46.6" });
    expect(call?.headers.Authorization).toBe("Bearer store-tok");
    const grant = http.requests.find((r) => r.url.endsWith("/oauth/token"));
    expect(new URLSearchParams(grant?.body ?? "").get("clientId")).toBe("app-id");
  });

  it.each<[string, (s: IfoodShippingCalls) => Promise<unknown>, string, "GET" | "POST"]>([
    ["quoteForOrder", (s) => s.quoteForOrder("ifood-1"), "/orders/ifood-1/deliveryAvailabilities", "GET"],
    ["requestDriver", (s) => s.requestDriver({ externalOrderId: "ifood-1", quote: { id: "q-1", expiresAt: new Date("2026-11-12T00:00:00Z") }, idempotencyKey: KEY }), "/orders/ifood-1/requestDriver", "POST"],
    ["cancelRequestDriver", (s) => s.cancelRequestDriver({ externalOrderId: "ifood-1", idempotencyKey: KEY }), "/orders/ifood-1/cancelRequestDriver", "POST"],
    ["tracking", (s) => s.tracking("ship-1"), "/orders/ship-1/tracking", "GET"],
    ["createOrder", (s) => s.createOrder({
      customer: { name: "Maria", phone: "11987654321" },
      delivery: { merchantFeeCents: 599, quote: { id: "q-1", expiresAt: new Date("2026-11-12T00:00:00Z") }, address: ADDRESS },
      items: [{ id: "i-1", name: "Burger", quantity: 1, unitPriceCents: 2500, optionsPriceCents: 0 }],
    }, KEY), "/merchants/merchant-IFOOD/orders", "POST"],
    ["cancel", (s) => s.cancel("ship-1", { code: "501", reason: "Desisti" }, KEY), "/orders/ship-1/cancel", "POST"],
    ["cancellationReasons", (s) => s.cancellationReasons("ship-1"), "/orders/ship-1/cancellationReasons", "GET"],
    ["confirmAddress", (s) => s.confirmAddress("ship-1", KEY), "/orders/ship-1/userConfirmAddress", "POST"],
    ["requestAddressChange", (s) => s.requestAddressChange("ship-1", ADDRESS, KEY), "/orders/ship-1/deliveryAddressChangeRequest", "POST"],
    ["acceptAddressChange", (s) => s.acceptAddressChange("ship-1", KEY), "/orders/ship-1/acceptDeliveryAddressChange", "POST"],
    ["denyAddressChange", (s) => s.denyAddressChange("ship-1", KEY), "/orders/ship-1/denyDeliveryAddressChange", "POST"],
    ["safeDelivery", (s) => s.safeDelivery("ship-1"), "/orders/ship-1/safeDelivery", "GET"],
  ])("%s reaches iFood's path on the store's token", async (_name, call, path, method) => {
    const http = iFood(() => ({ status: 500, body: "" }));
    const h = createHarness({ http });
    await h.connect();

    await call(await opened(h));
    const [sent] = shippingCalls(http);
    expect(sent?.url).toBe(`${API}${path}`);
    expect(sent?.method).toBe(method);
    expect(sent?.headers.Authorization).toBe("Bearer store-tok");
    if (method === "POST") expect(sent?.headers["Idempotency-Key"]).toBe(KEY);
  });

  it("orderDetails reads the order iFood made on the store's token, for matching on the call key (FUT-6962)", async () => {
    const http = iFood(() => ({ status: 200, body: JSON.stringify({ id: "ship-1", salesChannel: "POS", additionalInfo: { metadata: { callKey: "run-1:1" } }, items: [] }) }));
    const h = createHarness({ http });
    await h.connect();

    expect(await (await opened(h)).orderDetails("ship-1")).toEqual({
      kind: "order",
      order: { id: "ship-1", metadata: { callKey: "run-1:1" }, callKey: "run-1:1", items: [], salesChannel: "POS", pickupCode: null },
    });
    const sent = http.requests.find((r) => !r.url.endsWith("/oauth/token"));
    expect(sent?.url).toBe("https://merchant-api.ifood.com.br/order/v1.0/orders/ship-1");
    expect(sent?.method).toBe("GET");
    expect(sent?.headers.Authorization).toBe("Bearer store-tok");
  });

  it("reads the clock at each call, not when the connection was opened", async () => {
    const http = iFood();
    const h = createHarness({ http });
    await h.connect();
    const shipping = await opened(h);
    const quote = { id: "q-1", expiresAt: new Date(h.clock.at.getTime() + 60_000) };

    h.clock.at = new Date(h.clock.at.getTime() + 120_000);
    expect(await shipping.requestDriver({ externalOrderId: "ifood-1", quote, idempotencyKey: KEY })).toEqual({ kind: "invalid", reason: "QUOTE_EXPIRED" });
    expect(shippingCalls(http)).toEqual([]);
  });

  it("sends a create replayed under its own key past its quote's expiry, and refuses the same create sent as new", async () => {
    const http = iFood(() => ({ status: 500, body: "" }));
    const h = createHarness({ http });
    await h.connect();
    const shipping = await opened(h);
    const order = {
      customer: { name: "Maria", phone: "11987654321" },
      delivery: { merchantFeeCents: 599, quote: { id: "q-1", expiresAt: new Date(h.clock.at.getTime() - 1) }, address: ADDRESS },
      items: [{ id: "i-1", name: "Burger", quantity: 1, unitPriceCents: 2500, optionsPriceCents: 0 }],
    };

    expect(await shipping.createOrder(order, KEY)).toEqual({ kind: "invalid", reason: "QUOTE_EXPIRED" });
    expect(shippingCalls(http)).toEqual([]);
    expect(await shipping.createOrder(order, KEY, { replay: true })).toMatchObject({ kind: "uncertain" });
    expect(shippingCalls(http).map((sent) => sent.headers["Idempotency-Key"])).toEqual([KEY]);
  });

  it("sends a replay on a still-live quote exactly as a first create", async () => {
    const http = iFood(() => ({ status: 202, body: JSON.stringify({ id: "ifood-1", trackingUrl: null }) }));
    const h = createHarness({ http });
    await h.connect();
    const shipping = await opened(h);
    const order = {
      customer: { name: "Maria", phone: "11987654321" },
      delivery: { merchantFeeCents: 599, quote: { id: "q-1", expiresAt: new Date(h.clock.at.getTime() + 60_000) }, address: ADDRESS },
      items: [{ id: "i-1", name: "Burger", quantity: 1, unitPriceCents: 2500, optionsPriceCents: 0 }],
    };

    const first = await shipping.createOrder(order, KEY);
    const replayed = await shipping.createOrder(order, KEY, { replay: true });

    expect(replayed).toEqual(first);
    const [sentFirst, sentReplay] = shippingCalls(http);
    expect(sentReplay?.headers["Idempotency-Key"]).toBe(KEY);
    expect(sentReplay?.body).toBe(sentFirst?.body);
  });
});

describe("Shipping events reach the host's port first (FUT-6431)", () => {
  const shippingEvent = (orderId: string, code: string, extra: Record<string, unknown> = {}) => ({
    ...ifoodEvent(orderId, code),
    fullCode: code,
    salesChannel: "POS",
    ...extra,
  });
  const inboxRow = (h: Harness, eventId: string) => h.memory.tables.marketplaceInboxEvent.rows.find((row) => row.eventId === eventId);

  function hosted(answers: ShippingEventAnswer | Error) {
    const offered: ShippingEventDelivery[] = [];
    const h = createHarness({
      shippingEvent: async (delivery) => {
        offered.push(delivery);
        if (answers instanceof Error) throw answers;
        return answers;
      },
    });
    return { h, offered };
  }

  it("marks a Shipping event when normalizing, and nothing else", () => {
    const h = createHarness();
    expect(h.engine.normalize("IFOOD", shippingEvent("ship-1", "REQUEST_DRIVER_SUCCESS"))?.shipping).toBe(true);
    expect(h.engine.normalize("IFOOD", ifoodPlaced("ext-1"))?.shipping).toBeUndefined();
  });

  it("hands the event to the host, which applies it: PROCESSED, with the ingest switched off too", async () => {
    const { h, offered } = hosted({ kind: "processed" });
    await h.connect();
    await h.engine.saveIntegration({ clientId: TENANT, provider: "IFOOD", enabled: false });
    const payload = shippingEvent("ship-1", "REQUEST_DRIVER_SUCCESS");

    expect(await deliverIfood(h, payload)).toEqual({ kind: "shipping" });
    expect(offered).toEqual([
      { clientId: TENANT, provider: "IFOOD", eventId: payload.id, eventType: "REQUEST_DRIVER_SUCCESS", externalOrderId: "ship-1", payload },
    ]);
    expect(inboxRow(h, payload.id)).toMatchObject({ status: "PROCESSED" });
  });

  it("leaves a deferred event PENDING for the retry sweep, and settles an ignored one", async () => {
    const deferred = hosted({ kind: "deferred", reason: "the create has not committed" });
    await deferred.h.connect();
    const early = shippingEvent("ship-1", "REQUEST_DRIVER_SUCCESS");
    expect(await deliverIfood(deferred.h, early)).toEqual({ kind: "ignored", reason: "the create has not committed" });
    expect(inboxRow(deferred.h, early.id)).toMatchObject({ status: "PENDING" });

    const ignored = hosted({ kind: "ignored", reason: "the run's provider was cleared" });
    await ignored.h.connect();
    const late = shippingEvent("ship-1", "DELIVERY_CONCLUDED");
    expect(await deliverIfood(ignored.h, late)).toEqual({ kind: "ignored", reason: "the run's provider was cleared" });
    expect(inboxRow(ignored.h, late.id)).toMatchObject({ status: "IGNORED" });
  });

  it("goes on as before when the host answers notMine: an iFood cancel still cancels", async () => {
    const { h, offered } = hosted({ kind: "notMine" });
    await h.connect();
    await deliverIfood(h, ifoodPlaced("ext-1"));

    expect(await deliverIfood(h, shippingEvent("ext-1", "CANCELLED"))).toEqual({ kind: "cancelled" });
    expect(offered.map((d) => d.eventType)).toEqual(["CANCELLED"]);
  });

  it("records a host throw as FAILED", async () => {
    const { h } = hosted(new Error("host database down"));
    await h.connect();
    const payload = shippingEvent("ship-1", "REQUEST_DRIVER_FAILED");

    expect(await deliverIfood(h, payload)).toEqual({ kind: "failed", reason: "host database down" });
    expect(inboxRow(h, payload.id)).toMatchObject({ status: "FAILED" });
  });

  it("offers the retry sweep's replay to the host too", async () => {
    const answers: ShippingEventAnswer[] = [{ kind: "deferred", reason: "not yet" }, { kind: "processed" }];
    const h = createHarness({ shippingEvent: async () => answers.shift() ?? { kind: "notMine" } });
    await h.connect();
    const payload = shippingEvent("ship-1", "REQUEST_DRIVER_SUCCESS");
    await deliverIfood(h, payload);

    const [pending] = await h.engine.retryable();
    expect(await h.engine.reprocess(pending!)).toEqual({ kind: "shipping" });
    expect(inboxRow(h, payload.id)).toMatchObject({ status: "PROCESSED" });
  });
});
