import { describe, expect, it } from "vitest";

import type { ShippingEventAnswer, ShippingEventDelivery } from "../../core/shipping";
import type { MarketplaceAppCredentialsPort } from "../../core/linking-port";
import { NOW, TENANT, createHarness, deliverIfood, ifoodEvent, ifoodPlaced, scriptedHttp, type Harness } from "../../__tests__/harness";
import { readIfoodShippingEvent } from "../shipping-events";
import { ifoodOffPlatformOrder } from "./fixtures";

/* eslint-disable test-flakiness/no-test-isolation --
   Every case builds its OWN harness and its OWN host inside the case. */

/**
 * FUT-8992: iFood's courier delivered a store's own pedido, iFood said
 * CONCLUDED, and the pedido stayed on its way. The end of an off-platform
 * order goes by three names (`DELIVERY_CONCLUDED`, `CONCLUDED` and its code
 * `CON`); each reaches the host's `shippingEvent` port as the one it reads. An
 * order placed on iFood keeps the lifecycle, and only the lifecycle.
 */

const ENDS = ["DELIVERY_CONCLUDED", "CONCLUDED", "CON"] as const;
const ORDER = "ship-1";
const DAY_MS = 24 * 60 * 60 * 1000;

/** An event of the store's own order; `channel` null leaves `salesChannel` out. */
function event(code: string, { channel = "POS", id = `evt-${code}`, order = ORDER }: { channel?: string | null; id?: string; order?: string } = {}) {
  return { ...ifoodEvent(order, code, id), fullCode: code, ...(channel === null ? {} : { salesChannel: channel }) };
}

/** A host with one run, answering as an adopter does: only a stated channel is its own, a delivered run never moves again. */
function storeHost(orderId = ORDER) {
  const offered: ShippingEventDelivery[] = [];
  const steps: string[] = [];
  const shippingEvent = async (delivery: ShippingEventDelivery): Promise<ShippingEventAnswer> => {
    offered.push(delivery);
    const read = readIfoodShippingEvent(delivery.payload);
    if (read?.orderId !== orderId || read.salesChannel !== "POS") return { kind: "notMine" };
    if (steps.includes("DELIVERED")) return { kind: "ignored", reason: "the run is DELIVERED" };
    if (read.type === "DELIVERY_CONCLUDED") steps.push("DELIVERED");
    else if (read.type === "COURIER") steps.push(read.courier.step);
    return { kind: "processed" };
  };
  return { shippingEvent, offered, steps };
}

const APP = { clientId: "app-id", clientSecret: "app-secret", webhookSecret: null };
const appCredentials: MarketplaceAppCredentialsPort = (provider) => (provider === "IFOOD" ? APP : null);
const MERCHANT = "merchant-IFOOD";

/** The harness of a store linked through the app, whose next poll serves the event that arrives. */
async function polledStore(host: ReturnType<typeof storeHost>) {
  const pages: unknown[][] = [];
  const json = (body: unknown) => ({ status: 200, body: JSON.stringify(body) });
  const http = scriptedHttp((request) => {
    if (request.url.includes("/oauth/token")) return json({ accessToken: "app-token", type: "bearer", expiresIn: 21600 });
    if (request.url.includes("events:polling")) {
      const page = pages.shift();
      return page ? json(page) : { status: 204, body: "" };
    }
    if (/\/merchants\?/u.test(request.url)) return json([{ id: MERCHANT, name: "Loja" }]);
    if (request.url.includes("/merchant/v1.0/merchants/")) return json({ id: MERCHANT, address: { street: "Rua A", number: "1" } });
    return { status: 202, body: "" };
  });
  const h = createHarness({ http, appCredentials, shippingEvent: host.shippingEvent });
  await h.engine.startLink({ clientId: TENANT, provider: "IFOOD" });
  await h.engine.selectLinkedMerchant({ clientId: TENANT, provider: "IFOOD", merchantId: MERCHANT, actorId: null });
  const arrive = async (payload: unknown) => {
    pages.push([payload]);
    await h.engine.pollEvents();
  };
  return { h, arrive };
}

async function webhookStore(host: ReturnType<typeof storeHost>) {
  const h = createHarness({ shippingEvent: host.shippingEvent });
  await h.connect();
  return { h, arrive: async (payload: unknown) => void (await deliverIfood(h, payload)) };
}

const inboxRow = (h: Harness, eventId: string) => h.memory.tables.marketplaceInboxEvent.rows.find((row) => row.eventId === eventId);

describe.each([
  ["the webhook", webhookStore],
  ["the poll", polledStore],
] as const)("the end of an off-platform order through %s", (_door, open) => {
  it.each(ENDS)("%s delivers the run, offered once", async (code) => {
    const host = storeHost();
    const { h, arrive } = await open(host);

    await arrive(event(code));

    expect(host.steps).toEqual(["DELIVERED"]);
    expect(host.offered).toHaveLength(1);
    expect(host.offered[0]).toMatchObject({ clientId: TENANT, provider: "IFOOD", eventType: code, externalOrderId: ORDER, payload: event(code) });
    expect(inboxRow(h, `evt-${code}`)).toMatchObject({ status: "PROCESSED" });
  });

  it.each(ENDS.flatMap((first) => ENDS.filter((second) => second !== first).map((second) => [first, second] as const)))(
    "%s and then %s: the host is asked twice, and the second changes nothing",
    async (first, second) => {
      const host = storeHost();
      const { h, arrive } = await open(host);

      await arrive(event(first));
      await arrive(event(second));

      expect(host.offered.map((delivery) => delivery.eventType)).toEqual([first, second]);
      expect(host.steps).toEqual(["DELIVERED"]);
      expect(inboxRow(h, `evt-${second}`)).toMatchObject({ status: "IGNORED", error: "the run is DELIVERED" });
    },
  );

  it.each(ENDS)("%s twice under one id reaches the host once; under two ids the second changes nothing", async (code) => {
    const host = storeHost();
    const { arrive } = await open(host);

    await arrive(event(code));
    await arrive(event(code));
    expect(host.offered).toHaveLength(1);

    await arrive(event(code, { id: "evt-again" }));
    expect(host.offered).toHaveLength(2);
    expect(host.steps).toEqual(["DELIVERED"]);
  });

  it.each(ENDS)("%s before the collection delivers the run, and the late collection does not take it back", async (code) => {
    const host = storeHost();
    const { arrive } = await open(host);

    await arrive(event(code));
    await arrive(event("COLLECTED"));

    expect(host.offered.map((delivery) => delivery.eventType)).toEqual([code, "COLLECTED"]);
    expect(host.steps).toEqual(["DELIVERED"]);
  });

  it.each(ENDS)("%s naming no channel delivers a run whose earlier event stated it", async (code) => {
    const host = storeHost();
    const { h, arrive } = await open(host);

    await arrive(event("REQUEST_DRIVER_SUCCESS"));
    await arrive(event(code, { channel: null }));

    expect(host.steps).toEqual(["DELIVERED"]);
    expect(inboxRow(h, `evt-${code}`)).toMatchObject({ status: "PROCESSED", payload: event(code, { channel: null }) });
  });

  it.each(ENDS)("%s naming no channel, of an order nothing is known about, is left alone", async (code) => {
    const host = storeHost();
    const { h, arrive } = await open(host);

    // Another order of the same store is off-platform; it says nothing of this one.
    await arrive(event("REQUEST_DRIVER_SUCCESS", { order: "ship-2" }));
    await arrive(event(code, { channel: null }));

    expect(host.steps).toEqual([]);
    expect(inboxRow(h, `evt-${code}`)?.status).not.toBe("PROCESSED");
  });

  it.each(ENDS.flatMap((code) => (["IFOOD", null] as const).map((channel) => [code, channel] as const)))(
    "%s (salesChannel %s) of an order placed on iFood never moves a run",
    async (code, channel) => {
      const host = storeHost("ext-1");
      const { h, arrive } = await open(host);
      await arrive(ifoodPlaced("ext-1"));
      expect(h.created).toHaveLength(1);

      await arrive(event(code, { channel, order: "ext-1" }));

      expect(host.steps).toEqual([]);
      // As before FUT-8992: only the Shipping module's own name is offered.
      expect(host.offered.map((delivery) => delivery.payload)).toEqual(
        code === "DELIVERY_CONCLUDED" ? [event(code, { channel, order: "ext-1" })] : [],
      );
    },
  );
});

describe("an order placed on iFood keeps the lifecycle, and only the lifecycle", () => {
  it.each((["CONCLUDED", "CON"] as const).flatMap((code) => (["IFOOD", null] as const).map((channel) => [code, channel] as const)))(
    "%s (salesChannel %s) concludes the order through onLifecycle",
    async (code, channel) => {
      const host = storeHost("ext-1");
      const h = createHarness({ shippingEvent: host.shippingEvent, lifecycle: ["moved"] });
      await h.connect();
      const placed = await deliverIfood(h, ifoodPlaced("ext-1"));
      if (placed.kind !== "ingested") throw new Error(placed.kind);
      await h.engine.decide({ clientId: TENANT, orderId: placed.orderId, decision: "ACCEPT" });

      expect(await deliverIfood(h, event(code, { channel, order: "ext-1" }))).toMatchObject({ kind: "moved", lifecycle: "CONCLUDED" });
      expect(h.lifecycleCalls).toHaveLength(1);
      expect(host.offered).toEqual([]);
    },
  );
});

describe("which orders the engine knows as off-platform", () => {
  const unstated = event("CONCLUDED", { channel: null });

  it("one whose PLACED was fetched and refused as no sale", async () => {
    const host = storeHost();
    const { h, arrive } = await webhookStore(host);
    await arrive({ ...event("PLC", { channel: null, id: "evt-plc" }), order: ifoodOffPlatformOrder() });
    expect(inboxRow(h, "evt-plc")).toMatchObject({ status: "IGNORED" });
    // A fetched PLACED keeps its bare event: what the fetch learned is on the row's reason alone.
    inboxRow(h, "evt-plc")!.payload = event("PLC", { channel: null, id: "evt-plc" });

    await arrive(unstated);
    expect(host.steps).toEqual(["DELIVERED"]);
  });

  it("one whose order body said so, carried by the event", async () => {
    const host = storeHost();
    const { h, arrive } = await webhookStore(host);
    await arrive({ ...event("PLC", { channel: null, id: "evt-plc" }), order: ifoodOffPlatformOrder() });
    inboxRow(h, "evt-plc")!.error = null;

    await arrive(unstated);
    expect(host.steps).toEqual(["DELIVERED"]);
  });

  it("not one heard of only by another store, nor one heard of too long ago", async () => {
    const host = storeHost();
    const { h, arrive } = await webhookStore(host);
    await arrive(event("REQUEST_DRIVER_SUCCESS"));
    inboxRow(h, "evt-REQUEST_DRIVER_SUCCESS")!.clientId = "another-store";
    await arrive(unstated);
    expect(host.steps).toEqual([]);

    inboxRow(h, "evt-REQUEST_DRIVER_SUCCESS")!.clientId = TENANT;
    const late = new Date(NOW.getTime() + 3 * DAY_MS + 1);
    // Its arrival counts, not when the sweep settled it.
    inboxRow(h, "evt-REQUEST_DRIVER_SUCCESS")!.processedAt = late;
    h.setNow(late);
    await arrive(event("CONCLUDED", { channel: null, id: "evt-late" }));
    expect(host.steps).toEqual([]);
  });

  it.each([
    ["an end that states iFood's channel", event("CONCLUDED", { channel: "IFOOD" })],
    ["an end that states another order type", { ...event("CONCLUDED", { channel: null }), orderType: "DELIVERY" }],
    ["an event that ends nothing", event("COLLECTED", { channel: null })],
  ])("completes no payload but an unstated end's: %s stays as it came", async (_what, payload) => {
    const host = storeHost();
    const { arrive } = await webhookStore(host);
    await arrive(event("REQUEST_DRIVER_SUCCESS"));

    await arrive(payload);
    expect(host.steps).toEqual([]);
    expect(host.offered.slice(1).map((delivery) => delivery.payload)).toEqual(payload.code === "COLLECTED" ? [payload] : []);
  });

  it("not one the engine holds as a marketplace sale, whatever an event said", async () => {
    const host = storeHost("ext-1");
    const { arrive } = await webhookStore(host);
    await arrive(ifoodPlaced("ext-1"));
    await arrive(event("REQUEST_DRIVER_SUCCESS", { order: "ext-1" }));

    await arrive(event("CONCLUDED", { channel: null, order: "ext-1" }));
    expect(host.steps).toEqual([]);
  });

  it("one learned of after its end arrived: the retry sweep's replay delivers it", async () => {
    const host = storeHost();
    const h = createHarness({ shippingEvent: host.shippingEvent, lifecycle: ["moved"] });
    await h.connect();
    await deliverIfood(h, unstated);
    expect(inboxRow(h, unstated.id)).toMatchObject({ status: "PENDING" });
    expect(host.offered).toEqual([]);

    await deliverIfood(h, event("REQUEST_DRIVER_SUCCESS"));
    const [stored] = await h.engine.retryable();
    expect(await h.engine.reprocess(stored!)).toEqual({ kind: "shipping" });
    expect(host.steps).toEqual(["DELIVERED"]);
  });

  it("asks nothing when the host binds no Shipping port", async () => {
    const h = createHarness();
    await h.connect();
    await deliverIfood(h, event("REQUEST_DRIVER_SUCCESS"));
    expect(await deliverIfood(h, unstated)).toMatchObject({ kind: "ignored" });
  });

  it("records a lookup that throws as FAILED, for the retry sweep", async () => {
    const { h } = await webhookStore(storeHost());
    h.memory.db.marketplaceAcceptance.findFirst = async () => {
      throw new Error("database down");
    };
    expect(await deliverIfood(h, unstated)).toEqual({ kind: "failed", reason: "database down" });
    expect(inboxRow(h, unstated.id)).toMatchObject({ status: "FAILED", error: "database down" });
  });
});

describe("readIfoodShippingEvent on an end", () => {
  it.each(ENDS)("reads %s of an off-platform order as DELIVERY_CONCLUDED of POS, by the channel in any case or the order type", (code) => {
    const read = { type: "DELIVERY_CONCLUDED", salesChannel: "POS", orderId: ORDER };
    expect(readIfoodShippingEvent(event(code))).toMatchObject(read);
    expect(readIfoodShippingEvent(event(code, { channel: "pos" }))).toMatchObject(read);
    expect(readIfoodShippingEvent({ ...event(code, { channel: null }), orderType: "OFF_PLATFORM" })).toMatchObject(read);
  });

  it.each(["CONCLUDED", "CON"])("reads no Shipping event in %s of an iFood order, or of one that names no channel", (code) => {
    expect(readIfoodShippingEvent(event(code, { channel: "IFOOD" }))).toBeNull();
    expect(readIfoodShippingEvent(event(code, { channel: null }))).toBeNull();
  });

  it("reads CON by its code alone, as iFood sends it with no full code", () => {
    expect(readIfoodShippingEvent({ ...ifoodEvent(ORDER, "CON"), salesChannel: "POS" })).toMatchObject({ type: "DELIVERY_CONCLUDED" });
  });
});
