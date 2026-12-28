/* eslint-disable test-flakiness/no-test-isolation --
 * `h` is a harness each case builds for itself, never shared between cases.
 */
import { describe, expect, it } from "vitest";

import type { MarketplaceAdapter } from "../core/adapter";
import type { CatalogueJobPayload } from "../core/catalogue-job";
import type { CatalogueItem } from "../core/catalogue-port";
import { createIfoodAdapter } from "../ifood";
import { IFOOD_ADAPTER_COPY_EN_US } from "../ifood/en-US";
import { TENANT, createHarness, deliverIfood, ifoodPlaced, type Harness } from "./harness";

/**
 * The links the engine writes by itself are told to the host (FUT-9152,
 * `publishLinksChanged`): the one a publish makes, and an order's unmapped
 * SKUs. The marketplace is an argument of the port, never a case of it: the
 * publish is driven on two that this package does not know.
 */

const BURGER: CatalogueItem = { name: "Burger", description: null, imageUrl: null, categoryName: "Burgers", priceCents: 2500 };

/** A marketplace that takes every publish; `sku` is what it says its orders will carry. */
function takesAll(id: string, sku?: string): MarketplaceAdapter {
  return {
    ...createIfoodAdapter({ copy: IFOOD_ADAPTER_COPY_EN_US }),
    provider: id,
    catalogue: {
      mode: "push",
      publishItem: async () => ({ kind: "published", externalId: `ext-${id}`, ...(sku === undefined ? {} : { sku }) }),
      withdrawItem: async () => ({ kind: "accepted" }),
    },
  };
}

type Options = Parameters<typeof createHarness>[0];

const mount = (options: Options = {}) =>
  createHarness({
    adapters: [takesAll("PUSHY"), takesAll("OTHER", "their-code")],
    catalogue: { items: async (_client, ids) => new Map(ids.map((id) => [id, BURGER])), image: async () => null },
    ...options,
  });

async function publish(h: Harness, provider: string): Promise<unknown> {
  await h.engine.publish({ clientId: TENANT, provider, productId: "p-1" });
  const payload = h.enqueued.filter((job) => job.name === "marketplace.catalogue").at(-1)!.payload as unknown as CatalogueJobPayload;
  return h.engine.runCatalogue(payload, { attempt: 3, maxAttempts: 3 });
}

/** An order of these SKUs, one line each. */
const orderOf = (id: string, ...skus: string[]) => {
  const placed = ifoodPlaced(id);
  const items = skus.map((externalCode) => ({ externalCode, name: externalCode, quantity: 1, unitPrice: 10 }));
  return { ...placed, order: { ...placed.order, items, total: { orderAmount: 10 * skus.length } } };
};

describe("a publish that links its SKU", () => {
  it.each([
    ["PUSHY", "p-1"],
    ["OTHER", "their-code"],
  ])("%s: the host is told of the link by the SKU its orders carry", async (provider, externalSku) => {
    const h = mount();
    await h.connect(provider);

    await publish(h, provider);

    expect(h.linksChanged).toEqual([{ clientId: TENANT, links: [{ provider, externalSku }] }]);
  });

  it("says nothing when the SKU was mapped already", async () => {
    const h = mount();
    await h.connect("PUSHY");
    h.catalog.add("menu-2");
    await h.engine.setMenuLink({ clientId: TENANT, provider: "PUSHY", externalSku: "p-1", menuItemId: "menu-2" });

    await publish(h, "PUSHY");

    // Nor of the link the host itself asked for: that call answered it.
    expect(h.linksChanged).toEqual([]);
  });
});

describe("an order's unmapped SKUs", () => {
  it("are told at the first order and at each later one, each SKU once, never a mapped one", async () => {
    const h = createHarness();
    await h.connect();
    h.catalog.add("menu-1");
    await h.engine.setMenuLink({ clientId: TENANT, provider: "IFOOD", externalSku: "MAPPED", menuItemId: "menu-1" });

    await deliverIfood(h, orderOf("ext-1", "NEW", "MAPPED", "NEW", "ALSO-NEW"));
    await deliverIfood(h, orderOf("ext-2", "NEW"));
    await deliverIfood(h, orderOf("ext-3", "MAPPED"));

    const ifood = (...skus: string[]) => ({ clientId: TENANT, links: skus.map((externalSku) => ({ provider: "IFOOD", externalSku })) });
    expect(h.linksChanged).toEqual([ifood("NEW", "ALSO-NEW"), ifood("NEW")]);
  });

  it("are not told again by a redelivery of the same order", async () => {
    const h = createHarness();
    await h.connect();
    await deliverIfood(h, ifoodPlaced("ext-1"));

    await deliverIfood(h, ifoodPlaced("ext-1", "evt-again"));

    expect(h.linksChanged).toHaveLength(1);
  });

  it("are not told when the order's transaction rolls back", async () => {
    const h = createHarness({ failCreate: true });
    await h.connect();

    await deliverIfood(h, ifoodPlaced("ext-1"));

    expect(h.linksChanged).toEqual([]);
    expect(h.memory.tables.marketplaceMenuLink.rows).toEqual([]);
  });

  it("are told even when the host's half of the acceptance throws after the commit", async () => {
    const h = createHarness({ failHostHalf: true });
    await h.connect("IFOOD", { autoAccept: true });

    await deliverIfood(h, ifoodPlaced("ext-1"));

    expect(h.linksChanged).toHaveLength(1);
  });
});

describe("the port never changes what the engine does", () => {
  const failures: [string, () => void | Promise<void>][] = [
    [
      "throws",
      () => {
        throw new Error("the bus is down");
      },
    ],
    ["rejects", () => Promise.reject(new Error("the bus is down"))],
  ];

  it.each(failures)("%s: the order and the publish land, and the log says so", async (_name, linksChanged) => {
    const h = mount({ linksChanged, adapters: [takesAll("PUSHY"), createIfoodAdapter({ copy: IFOOD_ADAPTER_COPY_EN_US })] });
    await h.connect();
    await h.connect("PUSHY");

    expect(await deliverIfood(h, ifoodPlaced("ext-1"))).toMatchObject({ kind: "ingested" });
    expect(await publish(h, "PUSHY")).toEqual({ kind: "done", action: "publish" });

    expect(h.logged.filter((line) => line.level === "warn").map((line) => line.message)).toEqual([
      "marketplace: publishLinksChanged threw for 1 IFOOD link(s)",
      "marketplace: publishLinksChanged threw for 1 PUSHY link(s)",
    ]);
  });

  it("never answers: neither waits for it", async () => {
    const h = mount({ linksChanged: () => new Promise<void>(() => undefined), adapters: [takesAll("PUSHY"), createIfoodAdapter({ copy: IFOOD_ADAPTER_COPY_EN_US })] });
    await h.connect();
    await h.connect("PUSHY");

    expect(await deliverIfood(h, ifoodPlaced("ext-1"))).toMatchObject({ kind: "ingested" });
    expect(await publish(h, "PUSHY")).toEqual({ kind: "done", action: "publish" });
  });

  it("not bound: a host without it works as before", async () => {
    const h = createHarness({ linksChanged: "absent" });
    await h.connect();

    expect(await deliverIfood(h, ifoodPlaced("ext-1"))).toEqual({ kind: "ingested", orderId: "order-1", unmappedSkus: ["SKU-1"] });
    expect(h.logged.filter((line) => line.level !== "info")).toEqual([]);
  });
});
