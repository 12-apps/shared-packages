import { describe, expect, it } from "vitest";

import type { MarketplaceHttpRequest, MarketplaceHttpResponse } from "../../core/adapter";
import type { CatalogueCallContext, CatalogueImage, CatalogueItemOut } from "../../core/catalogue-port";
import { IFOOD_CATALOGUE, ifoodItemId, ifoodProductId } from "../catalogue";
import { tokenKeys } from "../../__tests__/token-keys";

/**
 * The iFood catalogue's request shapes against a fake HTTP client (FUT-4768):
 * the token, the category found or created by name, the photo uploaded as a
 * base64 data URL, the `PUT /items` body, and the withdraw's `PATCH
 * /items/status`. Every URL is the Catalog API v2.0's, from the portal's
 * Introduction and Endpoints pages (read 2026-11-13); the category list and
 * create are the DEFAULT catalog's (`/catalogs/{catalogId}/categories`,
 * FUT-6146: the merchant-level `/categories` route does not exist).
 */

const BASE = "https://merchant-api.ifood.com.br/catalog/v2.0/merchants/m-1";
const CATALOGS = `${BASE}/catalogs`;
const CATEGORIES = `${BASE}/catalogs/cg-default/categories`;
const CATALOG_LIST = { status: 200, body: JSON.stringify([{ catalogId: "cg-default", context: ["DEFAULT"], status: "AVAILABLE" }]) };
const TOKEN = { status: 200, body: JSON.stringify({ accessToken: "tok", expiresIn: 3600 }) };

const ITEM: CatalogueItemOut = {
  ref: "pub-1",
  productId: "p-1",
  externalId: null,
  name: "X-Burger",
  description: "Bun, beef, cheese",
  imageUrl: "https://img.test/x.png",
  categoryName: "Burgers",
  priceCents: 2550,
  storedImage: null,
};

function context(answer: (request: MarketplaceHttpRequest) => MarketplaceHttpResponse, image: CatalogueImage | null = null) {
  const recorded: MarketplaceHttpRequest[] = [];
  const ctx: CatalogueCallContext = {
    http: async (request) => {
      recorded.push(request);
      return answer(request);
    },
    credentials: { clientId: "app-id", clientSecret: "app-secret", webhookSecret: null },
    environment: "SANDBOX",
    tokens: new Map(),
    now: new Date("2026-11-13T12:00:00.000Z"),
    externalMerchantId: "m-1",
    loadImage: async () => image,
    category: (_name, resolve) => resolve(),
    forgetCategory: async () => undefined,
  };
  return { ctx, requests: recorded };
}

/** iFood as the fake answers it: an existing "Burgers" category unless told otherwise. */
function ifood(options: { categories?: unknown; put?: MarketplaceHttpResponse; patch?: MarketplaceHttpResponse } = {}) {
  return (request: MarketplaceHttpRequest): MarketplaceHttpResponse => {
    if (request.url.endsWith("/oauth/token")) return TOKEN;
    if (request.url === CATALOGS) return CATALOG_LIST;
    if (request.method === "GET" && request.url.endsWith("/items")) return { status: 200, body: JSON.stringify({ items: [] }) };
    if (request.method === "GET") return { status: 200, body: JSON.stringify(options.categories ?? [{ id: "cat-9", name: "burgers" }]) };
    if (request.url.endsWith("/categories")) return { status: 201, body: JSON.stringify({ id: "cat-new", name: "Burgers" }) };
    if (request.url.endsWith("/image/upload")) return { status: 200, body: JSON.stringify({ imagePath: "m-1/x.png" }) };
    if (request.method === "PATCH") return options.patch ?? { status: 200, body: "{}" };
    return options.put ?? { status: 200, body: "{}" };
  };
}

/** The status PATCH a withdraw makes; the reads that follow it are in catalogue-withdraw.test.ts. */
const pauseIn = (requests: MarketplaceHttpRequest[]) => requests.find((request) => request.method === "PATCH");

const json = (request: MarketplaceHttpRequest | undefined): unknown => JSON.parse(request?.body ?? "null");

describe("iFood catalogue, publish", () => {
  it("finds the category by name and PUTs the item with the price in reais, the product id as its external code", async () => {
    const { ctx, requests } = context(ifood());

    const result = await IFOOD_CATALOGUE.publishItem(ctx, ITEM);

    expect(result).toEqual({ kind: "published", externalId: ifoodItemId("pub-1"), sku: "p-1", image: null, categoryId: "cat-9" });
    expect(requests.map((request) => `${request.method} ${request.url}`)).toEqual([
      "POST https://merchant-api.ifood.com.br/authentication/v1.0/oauth/token",
      `GET ${CATALOGS}`,
      `GET ${CATEGORIES}`,
      `PUT ${BASE}/items`,
    ]);
    expect(requests[3]?.headers.Authorization).toBe("Bearer tok");
    expect(json(requests[3])).toEqual({
      item: {
        id: ifoodItemId("pub-1"),
        type: "DEFAULT",
        categoryId: "cat-9",
        status: "AVAILABLE",
        price: { value: 25.5 },
        externalCode: "p-1",
        productId: ifoodProductId("pub-1"),
      },
      products: [{ id: ifoodProductId("pub-1"), name: "X-Burger", description: "Bun, beef, cheese", externalCode: "p-1-product" }],
      optionGroups: [],
      options: [],
    });
  });

  it("creates a missing category, and uploads the photo the host's loader read", async () => {
    const { ctx, requests } = context(ifood({ categories: [] }), { contentType: "image/png", base64: "AAAA" });

    await IFOOD_CATALOGUE.publishItem(ctx, ITEM);

    const post = requests.find((request) => request.method === "POST" && request.url.endsWith("/categories"));
    expect(post?.url).toBe(CATEGORIES);
    expect(json(post)).toEqual({ name: "Burgers", status: "AVAILABLE", template: "DEFAULT" });
    const upload = requests.find((request) => request.url.endsWith("/image/upload"));
    expect(json(upload)).toEqual({ image: "data:image/png;base64,AAAA" });
    const put = json(requests.at(-1)) as { item: { categoryId: string }; products: { imagePath?: string }[] };
    expect(put.item.categoryId).toBe("cat-new");
    expect(put.products[0]?.imagePath).toBe("m-1/x.png");
  });

  it("reads the list again after creating a category and adopts the first of that name", async () => {
    const lists: string[] = [];
    const { ctx, requests } = context((request) => {
      if (request.url.endsWith("/oauth/token")) return TOKEN;
      if (request.url === CATALOGS) return CATALOG_LIST;
      if (request.method === "GET") {
        lists.push(request.url);
        // A first POST whose answer was lost made "cat-old"; this run's POST made "cat-new".
        const after = [{ id: "cat-old", name: "Burgers" }, { id: "cat-new", name: "Burgers" }];
        return { status: 200, body: JSON.stringify(lists.length === 1 ? [] : after) };
      }
      if (request.url.endsWith("/categories")) return { status: 201, body: JSON.stringify({ id: "cat-new", name: "Burgers" }) };
      return { status: 200, body: "{}" };
    });

    await IFOOD_CATALOGUE.publishItem(ctx, { ...ITEM, imageUrl: null });

    expect((json(requests.at(-1)) as { item: { categoryId: string } }).item.categoryId).toBe("cat-old");
    expect(lists).toEqual([CATEGORIES, CATEGORIES]);
    // One catalog lookup serves the find, the create and the re-read.
    expect(requests.filter((request) => request.url === CATALOGS)).toHaveLength(1);
  });

  it("never calls the merchant-level category route iFood does not have", async () => {
    const { ctx, requests } = context(ifood({ categories: [] }));

    await IFOOD_CATALOGUE.publishItem(ctx, { ...ITEM, imageUrl: null });

    expect(requests.map((request) => request.url)).not.toContain(`${BASE}/categories`);
  });

  it.each([403, 404])("answers a %i on the catalog list as iFood's refusal with its own words, and sends no item", async (status) => {
    const { ctx, requests } = context((request) =>
      request.url === CATALOGS ? { status, body: '{"message":"no Route matched with those values"}' } : ifood()(request),
    );

    expect(await IFOOD_CATALOGUE.publishItem(ctx, { ...ITEM, imageUrl: null })).toEqual({
      kind: "refused",
      status,
      message: '{"message":"no Route matched with those values"}',
    });
    expect(requests.some((request) => request.method === "PUT")).toBe(false);
  });

  it("encodes a catalogId that needs it in the category list and create", async () => {
    const spaced = { status: 200, body: JSON.stringify([{ catalogId: "cg 1", context: ["DEFAULT"], status: "AVAILABLE" }]) };
    const { ctx, requests } = context((request) => (request.url === CATALOGS ? spaced : ifood({ categories: [] })(request)));

    await IFOOD_CATALOGUE.publishItem(ctx, { ...ITEM, imageUrl: null });

    const categoryCalls = requests.filter((request) => request.url.endsWith("/categories")).map((request) => `${request.method} ${request.url}`);
    expect(categoryCalls).toEqual([
      `GET ${BASE}/catalogs/cg%201/categories`,
      `POST ${BASE}/catalogs/cg%201/categories`,
      `GET ${BASE}/catalogs/cg%201/categories`,
    ]);
  });

  it("finds the DEFAULT catalog among several contexts", async () => {
    const list = [
      { catalogId: "cg-indoor", context: ["INDOOR"], status: "AVAILABLE" },
      { catalogId: "cg-default", context: ["DEFAULT", "WHITELABEL"], status: "AVAILABLE" },
    ];
    const { ctx, requests } = context((request) =>
      request.url === CATALOGS ? { status: 200, body: JSON.stringify(list) } : ifood()(request),
    );

    expect(await IFOOD_CATALOGUE.publishItem(ctx, { ...ITEM, imageUrl: null })).toMatchObject({ kind: "published" });
    expect(requests.filter((request) => request.method === "GET").map((request) => request.url)).toEqual([CATALOGS, CATEGORIES]);
  });

  it("answers iFood's refusal of the category create with its status and words, and sends no item", async () => {
    const { ctx, requests } = context((request) =>
      request.method === "POST" && request.url === CATEGORIES
        ? { status: 422, body: '{"message":"invalid template"}' }
        : ifood({ categories: [] })(request),
    );

    expect(await IFOOD_CATALOGUE.publishItem(ctx, { ...ITEM, imageUrl: null })).toEqual({
      kind: "refused",
      status: 422,
      message: '{"message":"invalid template"}',
    });
    expect(requests.some((request) => request.method === "PUT")).toBe(false);
  });

  it("refuses a merchant with no DEFAULT catalog, and sends no item", async () => {
    const indoorOnly = JSON.stringify([{ catalogId: "cg-indoor", context: ["INDOOR"] }]);
    const { ctx, requests } = context((request) => (request.url === CATALOGS ? { status: 200, body: indoorOnly } : ifood()(request)));

    expect(await IFOOD_CATALOGUE.publishItem(ctx, { ...ITEM, imageUrl: null })).toEqual({
      kind: "refused",
      status: 200,
      message: `no DEFAULT catalog: ${indoorOnly}`,
    });
    expect(requests.some((request) => request.method === "PUT")).toBe(false);
  });

  it("re-reads the DEFAULT catalog's categories when a PUT says the stored category went stale", async () => {
    let puts = 0;
    const fake = context((request) => {
      if (request.method === "PUT") return puts++ === 0 ? { status: 404, body: "category not found" } : { status: 200, body: "{}" };
      return ifood({ categories: [{ id: "cat-fresh", name: "Burgers" }] })(request);
    });
    const ctx: CatalogueCallContext = {
      ...fake.ctx,
      category: async (_name, resolve) => (puts === 0 ? { id: "cat-gone" } : resolve()),
    };
    const { requests } = fake;

    const result = await IFOOD_CATALOGUE.publishItem(ctx, { ...ITEM, imageUrl: null });

    expect(result).toMatchObject({ kind: "published" });
    // One catalog lookup serves the stale check and the find again; the second category read stays.
    expect(requests.filter((request) => request.method === "GET").map((request) => request.url)).toEqual([
      CATALOGS,
      CATEGORIES,
      CATEGORIES,
    ]);
    expect((json(requests.at(-1)) as { item: { categoryId: string } }).item.categoryId).toBe("cat-fresh");
  });

  describe("a stored category iFood no longer has (FUT-7680)", () => {
    /** iFood with the category re-created as `cat-fresh`; the first PUT, into `cat-gone`, refused with `first`. */
    function recreated(
      first: MarketplaceHttpResponse,
      options: { second?: MarketplaceHttpResponse; catalogs?: MarketplaceHttpResponse[]; listed?: { id: string; name: string }[] } = {},
    ) {
      let puts = 0;
      const catalogs = [...(options.catalogs ?? [])];
      const forgotten: string[] = [];
      const fake = context((request) => {
        if (request.method === "PUT") return puts++ === 0 ? first : (options.second ?? { status: 200, body: "{}" });
        if (request.url === CATALOGS && catalogs.length > 0) return catalogs.shift() as MarketplaceHttpResponse;
        return ifood({ categories: options.listed ?? [{ id: "cat-fresh", name: "Burgers" }] })(request);
      });
      const ctx: CatalogueCallContext = {
        ...fake.ctx,
        // The engine's store: the old id until it is forgotten, then the adapter's find or create.
        category: async (_name, resolve) => (forgotten.length === 0 ? { id: "cat-gone" } : resolve()),
        forgetCategory: async (name, _hostCategoryId, staleId) => {
          forgotten.push(`${name} ${staleId}`);
        },
      };
      return { ctx, requests: fake.requests, forgotten, puts: () => puts };
    }

    it.each([400, 404, 409, 422])("recovers from a %i refusal: forgets the stored id, re-finds the category and publishes into it", async (status) => {
      const { ctx, requests, forgotten } = recreated({ status, body: `categoryId cat-gone not found` });

      const result = await IFOOD_CATALOGUE.publishItem(ctx, { ...ITEM, imageUrl: null });

      expect(result).toMatchObject({ kind: "published", externalId: ifoodItemId("pub-1"), categoryId: "cat-fresh" });
      expect(forgotten).toEqual(["Burgers cat-gone"]);
      const sentInto = requests
        .filter((request) => request.method === "PUT")
        .map((request) => (json(request) as { item: { categoryId: string } }).item.categoryId);
      expect(sentInto).toEqual(["cat-gone", "cat-fresh"]);
    });

    it("recovers when the body does not name the id, as long as the list no longer has it", async () => {
      const { ctx, forgotten } = recreated({ status: 400, body: "invalid item" });
      expect(await IFOOD_CATALOGUE.publishItem(ctx, { ...ITEM, imageUrl: null })).toMatchObject({ kind: "published", categoryId: "cat-fresh" });
      expect(forgotten).toEqual(["Burgers cat-gone"]);
    });

    it("creates the category again when iFood's list has none of that name", async () => {
      const { ctx, requests } = recreated({ status: 422, body: "unknown category" }, { listed: [] });

      const result = await IFOOD_CATALOGUE.publishItem(ctx, { ...ITEM, imageUrl: null });

      expect(result).toMatchObject({ kind: "published", categoryId: "cat-new" });
      expect(requests.some((request) => request.method === "POST" && request.url === CATEGORIES)).toBe(true);
    });

    it("keeps a refusal that is not about the category: the stored id is still in iFood's list", async () => {
      const { ctx, requests, forgotten } = recreated({ status: 422, body: "Item has no price" }, { listed: [{ id: "cat-gone", name: "Burgers" }] });

      expect(await IFOOD_CATALOGUE.publishItem(ctx, ITEM)).toEqual({ kind: "refused", status: 422, message: "Item has no price" });
      expect(forgotten).toEqual([]);
      expect(requests.filter((request) => request.method === "PUT")).toHaveLength(1);
    });

    it("answers the second refusal as it is, with no third PUT", async () => {
      const { ctx, puts } = recreated({ status: 404, body: "cat-gone" }, { second: { status: 422, body: "Item has no price" } });
      expect(await IFOOD_CATALOGUE.publishItem(ctx, { ...ITEM, imageUrl: null })).toEqual({ kind: "refused", status: 422, message: "Item has no price" });
      expect(puts()).toBe(2);
    });

    it("takes a refusal naming the id it was sent as stale when the list cannot be read", async () => {
      const edge = { status: 403, body: "<html>Access Denied</html>" };
      const { ctx, forgotten } = recreated({ status: 400, body: '{"message":"category cat-gone does not exist"}' }, { catalogs: [edge] });
      expect(await IFOOD_CATALOGUE.publishItem(ctx, { ...ITEM, imageUrl: null })).toMatchObject({ kind: "published", categoryId: "cat-fresh" });
      expect(forgotten).toEqual(["Burgers cat-gone"]);
    });

    it("answers iFood's refusal of the item when the find again is refused too", async () => {
      const edge = { status: 403, body: "<html>Access Denied</html>" };
      const { ctx, forgotten } = recreated(
        { status: 400, body: '{"message":"category cat-gone does not exist"}' },
        { catalogs: [edge, edge] },
      );
      expect(await IFOOD_CATALOGUE.publishItem(ctx, { ...ITEM, imageUrl: null })).toEqual({
        kind: "refused",
        status: 400,
        message: '{"message":"category cat-gone does not exist"}',
      });
      expect(forgotten).toEqual(["Burgers cat-gone"]);
    });

    it("keeps the refusal when the list cannot be read and the refusal does not name the id", async () => {
      const edge = { status: 403, body: "<html>Access Denied</html>" };
      const { ctx, forgotten } = recreated({ status: 400, body: "invalid item" }, { catalogs: [edge] });
      expect(await IFOOD_CATALOGUE.publishItem(ctx, { ...ITEM, imageUrl: null })).toEqual({ kind: "refused", status: 400, message: "invalid item" });
      expect(forgotten).toEqual([]);
    });

    it("never re-reads the list for a 429 or a 5xx: those are retries", async () => {
      for (const status of [429, 503]) {
        const { ctx, requests, forgotten } = recreated({ status, body: "cat-gone" });
        expect((await IFOOD_CATALOGUE.publishItem(ctx, { ...ITEM, imageUrl: null })).kind).toBe("retry");
        expect(forgotten).toEqual([]);
        expect(requests.filter((request) => request.method === "GET")).toHaveLength(0);
      }
    });
  });

  it("names the same item on every retry: the ids are derived from the publication", () => {
    expect(ifoodItemId("pub-1")).toBe(ifoodItemId("pub-1"));
    expect(ifoodItemId("pub-1")).not.toBe(ifoodItemId("pub-2"));
    expect(ifoodItemId("pub-1")).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u);
  });

  it("answers iFood's refusal with iFood's own words, and a 429 or 5xx as a retry", async () => {
    const refused = context(ifood({ put: { status: 422, body: "Item has no price" } }));
    expect(await IFOOD_CATALOGUE.publishItem(refused.ctx, ITEM)).toEqual({
      kind: "refused",
      status: 422,
      message: "Item has no price",
    });
    const limited = context(ifood({ put: { status: 429, body: "slow down" } }));
    expect((await IFOOD_CATALOGUE.publishItem(limited.ctx, ITEM)).kind).toBe("retry");
  });

  it("forgets a token iFood refused, so the retry fetches another", async () => {
    const { ctx } = context(ifood({ put: { status: 401, body: "" } }));
    expect((await IFOOD_CATALOGUE.publishItem(ctx, ITEM)).kind).toBe("retry");
    expect(tokenKeys(ctx.tokens)).toEqual([]);
  });

  it("is a retry when the call never got an answer", async () => {
    const { ctx } = context(() => {
      throw new Error("socket hang up");
    });
    expect(await IFOOD_CATALOGUE.publishItem(ctx, ITEM)).toEqual({ kind: "retry", reason: "socket hang up" });
  });
});

describe("iFood catalogue, the photo", () => {
  const PNG = { contentType: "image/png", base64: "AAAA" };
  const uploads = (requests: MarketplaceHttpRequest[]) => requests.filter((request) => request.url.endsWith("/image/upload"));
  const putImage = (requests: MarketplaceHttpRequest[]) =>
    (json(requests.at(-1)) as { products: { imagePath?: string }[] }).products[0]?.imagePath;

  it("reuses the photo iFood holds for the same URL instead of uploading it again", async () => {
    const { ctx, requests } = context(ifood(), PNG);
    const stored = { ref: "m-1/old.png", sourceUrl: ITEM.imageUrl! };

    const result = await IFOOD_CATALOGUE.publishItem(ctx, { ...ITEM, storedImage: stored });

    expect(uploads(requests)).toEqual([]);
    expect(putImage(requests)).toBe("m-1/old.png");
    expect(result).toMatchObject({ kind: "published", image: stored });
  });

  it("uploads again when the photo URL changed, and answers the new reference", async () => {
    const { ctx, requests } = context(ifood(), PNG);

    const result = await IFOOD_CATALOGUE.publishItem(ctx, { ...ITEM, storedImage: { ref: "m-1/old.png", sourceUrl: "https://img.test/old.png" } });

    expect(uploads(requests)).toHaveLength(1);
    expect(result).toMatchObject({ image: { ref: "m-1/x.png", sourceUrl: ITEM.imageUrl } });
  });

  it("keeps the photo iFood holds when the loader reads nothing, since the PUT replaces the whole item", async () => {
    const { ctx, requests } = context(ifood(), null);

    await IFOOD_CATALOGUE.publishItem(ctx, { ...ITEM, storedImage: { ref: "m-1/old.png", sourceUrl: "https://img.test/old.png" } });

    expect(putImage(requests)).toBe("m-1/old.png");
  });

  it("publishes without the photo when iFood refuses it as too large, and says so as a warning", async () => {
    const tooLarge = (request: MarketplaceHttpRequest) =>
      request.url.endsWith("/image/upload") ? { status: 413, body: "too large" } : ifood()(request);
    const { ctx, requests } = context(tooLarge, PNG);

    const result = await IFOOD_CATALOGUE.publishItem(ctx, ITEM);

    expect(result).toMatchObject({ kind: "published", image: null, warning: "IMAGE_TOO_LARGE" });
    expect(putImage(requests)).toBeUndefined();
  });
});

describe("iFood catalogue, withdraw", () => {
  it("pauses the item by the id the publish answered", async () => {
    const { ctx, requests } = context(ifood());

    const result = await IFOOD_CATALOGUE.withdrawItem(ctx, { ref: "pub-1", productId: "p-1", externalId: "item-77" });

    expect(result).toEqual({ kind: "accepted" });
    expect(pauseIn(requests)?.url).toBe(`${BASE}/items/status`);
    expect(json(pauseIn(requests))).toEqual({ itemId: "item-77", status: "UNAVAILABLE" });
  });

  it("treats an item iFood does not have as already out", async () => {
    const { ctx, requests } = context(ifood({ patch: { status: 404, body: "not found" } }));

    expect(await IFOOD_CATALOGUE.withdrawItem(ctx, { ref: "pub-1", productId: "p-1", externalId: null })).toEqual({ kind: "accepted" });
    expect(json(pauseIn(requests))).toEqual({ itemId: ifoodItemId("pub-1"), status: "UNAVAILABLE" });
  });
});
