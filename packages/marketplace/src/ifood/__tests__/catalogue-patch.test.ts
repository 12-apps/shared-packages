import { describe, expect, it } from "vitest";

import type { MarketplaceHttpRequest, MarketplaceHttpResponse } from "../../core/adapter";
import { sentItemOf } from "../../core/catalogue-changes";
import type { CatalogueCallContext, CatalogueImage, CatalogueItemOut, CatalogueOption } from "../../core/catalogue-port";
import { IFOOD_CATALOGUE, ifoodItemId } from "../catalogue";
import { ifoodOptionId } from "../catalogue-options";

/**
 * An iFood re-publish sends only what changed (FUT-7396), against a fake HTTP
 * client with the shapes iFood's API took live on 2026-12-18: `PATCH
 * /items/price`, `/options/price` and `/options/status`. The homologation case:
 * "Produto Teste" with one group of two complements, the second changed.
 */

const BASE = "https://merchant-api.ifood.com.br/catalog/v2.0/merchants/m-1";
const TOKEN = { status: 200, body: JSON.stringify({ accessToken: "tok", expiresIn: 3600 }) };
const CATALOG_LIST = { status: 200, body: JSON.stringify([{ catalogId: "cg-default", context: ["DEFAULT"], status: "AVAILABLE" }]) };
const ITEM_ID = ifoodItemId("pub-1");
const SECOND = ifoodOptionId("pub-1", "extras", "c2");

const PUBLISHED: CatalogueItemOut = {
  ref: "pub-1",
  productId: "p-1",
  externalId: ITEM_ID,
  name: "Produto Teste",
  description: null,
  imageUrl: "https://img.test/produto.png",
  categoryName: "Teste Homologação",
  priceCents: 2500,
  storedImage: { ref: "m-1/produto.png", sourceUrl: "https://img.test/produto.png" },
  optionGroups: [
    {
      ref: "extras",
      name: "Adicionais",
      min: 0,
      max: 2,
      options: [
        { ref: "c1", name: "Complemento A", priceCents: 250, available: true, imageUrl: null },
        { ref: "c2", name: "Complemento B", priceCents: 400, available: true, imageUrl: "https://img.test/b.png" },
      ],
    },
  ],
  sentOptions: {
    c1: { imageRef: null, imageSourceUrl: null, priceCents: 250, available: true },
    c2: { imageRef: "m-1/b.png", imageSourceUrl: "https://img.test/b.png", priceCents: 400, available: true },
  },
  sentPriceCents: 2500,
  live: true,
};

/** The item as published, then changed: the item itself, and its second complement. */
function changed(item: Partial<CatalogueItemOut>, second: Partial<CatalogueOption> = {}): CatalogueItemOut {
  const base = { ...PUBLISHED, sentItem: sentItemOf(PUBLISHED) };
  return {
    ...base,
    ...item,
    optionGroups: base.optionGroups?.map((group) => ({
      ...group,
      options: group.options.map((option) => (option.ref === "c2" ? { ...option, ...second } : option)),
    })),
  };
}

const loadImage = async (url: string): Promise<CatalogueImage | null> => ({ contentType: "image/png", base64: url.split("/").at(-1) ?? "" });

function context(answer: (request: MarketplaceHttpRequest) => MarketplaceHttpResponse = ifood) {
  const requests: MarketplaceHttpRequest[] = [];
  const ctx: CatalogueCallContext = {
    http: async (request) => {
      requests.push(request);
      return answer(request);
    },
    credentials: { clientId: "app-id", clientSecret: "app-secret", webhookSecret: null },
    environment: "SANDBOX",
    tokens: new Map(),
    now: new Date("2026-12-18T12:00:00.000Z"),
    externalMerchantId: "m-1",
    loadImage,
    category: (_name, resolve) => resolve(),
    forgetCategory: async () => undefined,
  };
  return { ctx, requests };
}

function ifood(request: MarketplaceHttpRequest): MarketplaceHttpResponse {
  if (request.url.endsWith("/oauth/token")) return TOKEN;
  if (request.url === `${BASE}/catalogs`) return CATALOG_LIST;
  if (request.method === "GET") return { status: 200, body: JSON.stringify([{ id: "cat-9", name: "Teste Homologação" }]) };
  if (request.url.endsWith("/image/upload")) {
    const file = String((JSON.parse(request.body ?? "{}") as { image?: string }).image).split(",")[1] ?? "";
    return { status: 201, body: JSON.stringify({ imagePath: `m-1/${file}` }) };
  }
  // iFood answers a PATCH 200 with an empty body (measured 2026-12-18).
  return { status: 200, body: request.method === "PATCH" ? "" : "{}" };
}

/** The catalogue calls made, as `METHOD path` plus the body, the token and the category reads left out. */
const calls = (requests: MarketplaceHttpRequest[]) =>
  requests
    .filter((request) => !request.url.endsWith("/oauth/token") && request.method !== "GET")
    .map((request) => [`${request.method} ${request.url.replace(`${BASE}/`, "")}`, JSON.parse(request.body || "null") as unknown]);

type Body = { item: { price: { value: number } }; options: { id: string; status: string; price: { value: number } }[]; products: { name: string }[] };

describe("iFood catalogue, a change to an item already published (FUT-7396)", () => {
  it("sends a new item price as PATCH items/price and nothing else", async () => {
    const { ctx, requests } = context();
    const result = await IFOOD_CATALOGUE.publishItem(ctx, changed({ priceCents: 2790 }));
    expect(calls(requests)).toEqual([["PATCH items/price", { itemId: ITEM_ID, price: { value: 27.9 } }]]);
    expect(result).toMatchObject({ kind: "published", externalId: ITEM_ID, sku: "p-1" });
    expect(result).not.toHaveProperty("image");
  });

  it("sends a complement's price and pause as PATCH options/price and options/status", async () => {
    const { ctx, requests } = context();
    const result = await IFOOD_CATALOGUE.publishItem(ctx, changed({}, { priceCents: 450, available: false }));
    expect(calls(requests)).toEqual([
      ["PATCH options/price", { optionId: SECOND, price: { value: 4.5 } }],
      ["PATCH options/status", { optionId: SECOND, status: "UNAVAILABLE" }],
    ]);
    if (result.kind !== "published") throw new Error(result.kind);
    expect(result.options?.c2).toEqual({ imageRef: "m-1/b.png", imageSourceUrl: "https://img.test/b.png", priceCents: 450, available: false });
  });

  it("sends a new name and photo through the PUT at the prices last sent, then PATCHes the new prices and the pause", async () => {
    const { ctx, requests } = context();
    const result = await IFOOD_CATALOGUE.publishItem(
      ctx,
      changed(
        { name: "Produto Teste 2", priceCents: 2790 },
        { name: "Complemento B2", imageUrl: "https://img.test/b2.png", priceCents: 450, available: false },
      ),
    );
    const made = calls(requests);
    expect(made.map(([what]) => what)).toEqual([
      "POST image/upload",
      "PUT items",
      "PATCH items/price",
      "PATCH options/price",
      "PATCH options/status",
    ]);
    const put = made[1]?.[1] as Body;
    expect(put.item.price).toEqual({ value: 25 });
    expect(put.products.map((product) => product.name)).toContain("Produto Teste 2");
    expect(put.products.map((product) => product.name)).toContain("Complemento B2");
    const second = put.options.find((option) => option.id === SECOND);
    expect(second).toMatchObject({ status: "AVAILABLE", price: { value: 4 } });
    if (result.kind !== "published") throw new Error(result.kind);
    expect(result.options?.c2).toEqual({ imageRef: "m-1/b2.png", imageSourceUrl: "https://img.test/b2.png", priceCents: 450, available: false });
  });

  it("puts a withdrawn item back on sale through the PUT (iFood answers 200 to a PATCH for an item it lost), then items/status and its new price", async () => {
    const { ctx, requests } = context();
    await IFOOD_CATALOGUE.publishItem(ctx, changed({ live: false, priceCents: 2600 }));
    const made = calls(requests);
    expect(made.map(([what]) => what)).toEqual(["PUT items", "PATCH items/status", "PATCH items/price"]);
    expect((made[0]?.[1] as Body).item.price).toEqual({ value: 25 });
    expect(made.slice(1)).toEqual([
      ["PATCH items/status", { itemId: ITEM_ID, status: "AVAILABLE" }],
      ["PATCH items/price", { itemId: ITEM_ID, price: { value: 26 } }],
    ]);
  });

  it("puts a withdrawn item with no change back on sale through the PUT, then items/status", async () => {
    const { ctx, requests } = context();
    await IFOOD_CATALOGUE.publishItem(ctx, changed({ live: false }));
    expect(calls(requests).map(([what]) => what)).toEqual(["PUT items", "PATCH items/status"]);
  });

  it("sends the whole item when nothing changed, and on a first publish", async () => {
    for (const item of [changed({}), { ...PUBLISHED, externalId: null, sentPriceCents: null }]) {
      const { ctx, requests } = context();
      await IFOOD_CATALOGUE.publishItem(ctx, item);
      expect(calls(requests).map(([what]) => what)).toEqual(["PUT items"]);
    }
  });

  it("ends the publish with iFood's refusal of a PATCH", async () => {
    const { ctx } = context((request) =>
      request.url.endsWith("options/status") ? { status: 400, body: JSON.stringify({ message: "bad status" }) } : ifood(request),
    );
    const result = await IFOOD_CATALOGUE.publishItem(ctx, changed({}, { available: false }));
    expect(result).toMatchObject({ kind: "refused", status: 400 });
    expect(result).not.toHaveProperty("partial");
  });

  it("a first PATCH refused with nothing landed answers the bare refusal, so the row keeps its last send", async () => {
    const { ctx } = context((request) =>
      request.url.endsWith("options/price") ? { status: 400, body: JSON.stringify({ message: "bad price" }) } : ifood(request),
    );
    const result = await IFOOD_CATALOGUE.publishItem(ctx, changed({}, { priceCents: 450 }));
    expect(result).toMatchObject({ kind: "refused", status: 400 });
    expect(result).not.toHaveProperty("partial");
  });

  it("a PATCH refused after another landed answers the refusal with what landed", async () => {
    const { ctx } = context((request) =>
      request.url.endsWith("options/status") ? { status: 400, body: JSON.stringify({ message: "bad status" }) } : ifood(request),
    );
    const result = await IFOOD_CATALOGUE.publishItem(ctx, changed({}, { priceCents: 450, available: false }));
    expect(result).toMatchObject({ kind: "refused", status: 400 });
    expect(result).toHaveProperty("partial", {
      externalId: ITEM_ID,
      sentPriceCents: 2500,
      options: {
        c1: { imageRef: null, imageSourceUrl: null, priceCents: 250, available: true },
        c2: { imageRef: "m-1/b.png", imageSourceUrl: "https://img.test/b.png", priceCents: 450, available: true },
      },
    });
  });

  it("a PATCH refused after the PUT landed answers the refusal with the PUT's state, at the prices last sent", async () => {
    const { ctx } = context((request) =>
      request.url.endsWith("items/price") ? { status: 400, body: JSON.stringify({ message: "bad price" }) } : ifood(request),
    );
    const result = await IFOOD_CATALOGUE.publishItem(ctx, changed({ name: "Produto Teste 2", priceCents: 2790 }, { imageUrl: "https://img.test/b2.png" }));
    expect(result).toMatchObject({
      kind: "refused",
      partial: { externalId: ITEM_ID, sentPriceCents: 2500, options: { c2: { imageRef: "m-1/b2.png", priceCents: 400, available: true } } },
    });
  });

  it("a refused PUT answers no part as landed", async () => {
    const { ctx } = context((request) => (request.method === "PUT" ? { status: 400, body: JSON.stringify({ message: "bad item" }) } : ifood(request)));
    const result = await IFOOD_CATALOGUE.publishItem(ctx, changed({ name: "Produto Teste 2", priceCents: 2790 }));
    expect(result).toMatchObject({ kind: "refused", status: 400 });
    expect(result).not.toHaveProperty("partial");
  });
});

describe("iFood catalogue, a PATCH-only change into a category re-created since (FUT-7680)", () => {
  /** The context, with the category the engine stores now and a record of each forget. */
  function storing(storedId: string, answer: (request: MarketplaceHttpRequest) => MarketplaceHttpResponse = ifood) {
    const fake = context(answer);
    const forgotten: string[] = [];
    const ctx: CatalogueCallContext = {
      ...fake.ctx,
      category: async () => ({ id: storedId }),
      forgetCategory: async (name, _hostCategoryId, staleId) => void forgotten.push(`${name} ${staleId}`),
    };
    return { ctx, requests: fake.requests, forgotten };
  }

  it("PATCHes only when the item was last sent into the category id stored now", async () => {
    const { ctx, requests } = storing("cat-9");
    const item = changed({ priceCents: 2790 });
    const result = await IFOOD_CATALOGUE.publishItem(ctx, { ...item, sentItem: { ...sentItemOf(PUBLISHED), categoryId: "cat-9" } });
    expect(calls(requests)).toEqual([["PATCH items/price", { itemId: ITEM_ID, price: { value: 27.9 } }]]);
    expect(result).toMatchObject({ kind: "published", externalId: ITEM_ID });
  });

  it("sends the whole item into the stored category first when the item was last sent into another id, then PATCHes", async () => {
    const { ctx, requests } = storing("cat-new");
    const item = changed({ priceCents: 2790 });
    const result = await IFOOD_CATALOGUE.publishItem(ctx, { ...item, sentItem: { ...sentItemOf(PUBLISHED), categoryId: "cat-gone" } });
    const made = calls(requests);
    expect(made.map(([what]) => what)).toEqual(["PUT items", "PATCH items/price"]);
    expect((made[0]?.[1] as { item: { categoryId: string } }).item.categoryId).toBe("cat-new");
    expect(result).toMatchObject({ kind: "published", externalId: ITEM_ID, categoryId: "cat-new" });
  });

  it("keeps the PATCH-only plan for an item sent before FUT-7680 (no category id kept) while its category is on iFood", async () => {
    const { ctx, requests } = storing("cat-9");
    const result = await IFOOD_CATALOGUE.publishItem(ctx, changed({ priceCents: 2790 }));
    expect(calls(requests)).toEqual([["PATCH items/price", { itemId: ITEM_ID, price: { value: 27.9 } }]]);
    expect(result).toMatchObject({ kind: "published" });
  });

  it("sends the whole item when the store deleted the category on iFood's portal, forgetting the stored id", async () => {
    const { ctx, requests, forgotten } = storing("cat-gone");
    const item = changed({ priceCents: 2790 });
    const result = await IFOOD_CATALOGUE.publishItem(ctx, { ...item, sentItem: { ...sentItemOf(PUBLISHED), categoryId: "cat-gone" } });
    expect(forgotten).toEqual([`${PUBLISHED.categoryName} cat-gone`]);
    expect(calls(requests).map(([what]) => what)).toEqual(["PUT items", "PATCH items/price"]);
    expect(result).toMatchObject({ kind: "published" });
  });

  it("sends the whole item for an item sent before FUT-7680 whose category iFood no longer has", async () => {
    const { ctx, requests, forgotten } = storing("cat-gone");
    await IFOOD_CATALOGUE.publishItem(ctx, changed({ priceCents: 2790 }));
    expect(forgotten).toEqual([`${PUBLISHED.categoryName} cat-gone`]);
    expect(calls(requests).map(([what]) => what)).toEqual(["PUT items", "PATCH items/price"]);
  });

  it("answers a category list it cannot read, and sends nothing", async () => {
    const { ctx, requests } = storing("cat-9", (request) =>
      request.method === "GET" && request.url.includes("/categories") ? { status: 503, body: "down" } : ifood(request),
    );
    const item = changed({ priceCents: 2790 });
    const result = await IFOOD_CATALOGUE.publishItem(ctx, { ...item, sentItem: { ...sentItemOf(PUBLISHED), categoryId: "cat-9" } });
    expect(result).toMatchObject({ kind: "retry" });
    expect(calls(requests)).toEqual([]);
  });

  it("answers the category's failure, and sends nothing, when the category cannot be resolved", async () => {
    const fake = context();
    const ctx: CatalogueCallContext = { ...fake.ctx, category: async () => ({ kind: "retry", reason: "another publish is creating it" }) };
    const item = changed({ priceCents: 2790 });
    const result = await IFOOD_CATALOGUE.publishItem(ctx, { ...item, sentItem: { ...sentItemOf(PUBLISHED), categoryId: "cat-9" } });
    expect(result).toEqual({ kind: "retry", reason: "another publish is creating it" });
    expect(calls(fake.requests)).toEqual([]);
  });

  it("keeps the category id of a whole PUT that landed when a later PATCH failed", async () => {
    const fake = context((request) =>
      request.method === "PATCH" ? { status: 422, body: "price refused" } : ifood(request),
    );
    const ctx: CatalogueCallContext = { ...fake.ctx, category: async () => ({ id: "cat-new" }) };
    const item = changed({ priceCents: 2790 });
    const result = await IFOOD_CATALOGUE.publishItem(ctx, { ...item, sentItem: { ...sentItemOf(PUBLISHED), categoryId: "cat-gone" } });
    expect(result).toMatchObject({ kind: "refused", status: 422, partial: { externalId: ITEM_ID, categoryId: "cat-new" } });
  });
});
