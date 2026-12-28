import { describe, expect, it } from "vitest";

import type { ShippingEventAnswer, ShippingEventDelivery } from "../../core/shipping";
import type { MarketplaceAppCredentialsPort } from "../../core/linking-port";
import { TENANT, createHarness, deliverIfood, ifoodEvent, ifoodPlaced, scriptedHttp, type Harness } from "../../__tests__/harness";
import { readIfoodShippingEvent } from "../shipping-events";

/* eslint-disable test-flakiness/no-test-isolation --
   Every case builds its OWN harness and its OWN host inside the case. */

/**
 * FUT-8992: iFood ended a store's own delivery with CONCLUDED, and the
 * pedido stayed on its way. The end of an off-platform
 * order goes by three names (`DELIVERY_CONCLUDED`, `CONCLUDED` and its code
 * `CON`); each reaches the host's `shippingEvent` port as the one it reads. An
 * order placed on iFood keeps the lifecycle, and only the lifecycle.
 */

const ENDS = ["DELIVERY_CONCLUDED", "CONCLUDED", "CON"] as const;
const ORDER = "ship-1";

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

  it.each(ENDS)("%s that states neither a channel nor an order type is not read as off-platform, whatever came before", async (code) => {
    const host = storeHost();
    const { h, arrive } = await open(host);
    const unstated = event(code, { channel: null });

    await arrive(event("REQUEST_DRIVER_SUCCESS"));
    await arrive(unstated);

    // As before FUT-8992: the Shipping module's own name is offered as it came, the order's name is not.
    expect(host.offered.slice(1).map((delivery) => delivery.payload)).toEqual(code === "DELIVERY_CONCLUDED" ? [unstated] : []);
    expect(host.steps).toEqual([]);
    expect(inboxRow(h, `evt-${code}`)).toMatchObject({ status: "IGNORED" });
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

/** The name of every read made from here on, in order. The table answers unwatched, so a read it makes of itself is not counted. */
function countReads(h: Harness): string[] {
  const reads: string[] = [];
  const watched = Object.entries(h.memory.db).map(([table, delegate]) => {
    const get = (target: object, method: string): unknown => {
      const member: unknown = Reflect.get(target, method);
      if (typeof member !== "function") return member;
      return (...args: unknown[]): unknown => {
        if (/^find/u.test(method)) reads.push(`${table}.${method}`);
        return Reflect.apply(member, target, args);
      };
    };
    return [table, new Proxy(delegate, { get })];
  });
  Object.assign(h.memory.db, Object.fromEntries(watched));
  return reads;
}

describe("the reads of an order's end, with the Shipping port bound", () => {
  // The store, the dedupe, and with `followStatus` on the order the lifecycle looks for: what they cost before FUT-8992.
  const STORE = "marketplaceIntegration.findUnique";
  const DEDUPE = "marketplaceInboxEvent.findUnique";
  const ORDER_READ = "marketplaceAcceptance.findFirst";

  it.each([
    ["an iFood sale's, naming no channel", { channel: null, order: "ext-1" }],
    ["an iFood sale's, naming IFOOD", { channel: "IFOOD", order: "ext-1" }],
    ["an unknown order's, naming no channel", { channel: null }],
  ])("CONCLUDED of %s costs what it did", async (_what, stated) => {
    const reads: Record<string, string[]> = {};
    for (const followStatus of [true, false]) {
      const h = createHarness({ shippingEvent: storeHost("ext-1").shippingEvent, lifecycle: ["moved"] });
      await h.connect("IFOOD", { followStatus });
      await deliverIfood(h, ifoodPlaced("ext-1"));
      const counted = countReads(h);
      await deliverIfood(h, event("CONCLUDED", stated));
      reads[String(followStatus)] = [...counted];
    }
    expect(reads).toEqual({ true: [STORE, DEDUPE, ORDER_READ], false: [STORE, DEDUPE] });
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
