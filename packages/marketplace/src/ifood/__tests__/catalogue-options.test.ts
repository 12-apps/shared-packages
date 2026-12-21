import { describe, expect, it } from "vitest";

import type { MarketplaceHttpRequest, MarketplaceHttpResponse } from "../../core/adapter";
import type { CatalogueCallContext, CatalogueImage, CatalogueItemOut } from "../../core/catalogue-port";
import { IFOOD_CATALOGUE, ifoodItemId, ifoodProductId } from "../catalogue";
import { ifoodOptionGroupId, ifoodOptionId, ifoodOptionProductId } from "../catalogue-options";
import { IFOOD_CATALOGUE_READER } from "../catalogue-read";
import { IFOOD_IMAGE_BASE_URL } from "../catalogue-snapshot";

/**
 * An item published to iFood with its option groups (FUT-7395), against a fake
 * HTTP client. The body's shape is the one iFood's sandbox took on 2026-12-17
 * and 2026-12-18 (`PUT /items` answered 200 and echoed every group, option and
 * option product): the item's product lists its groups with min and max, each
 * group lists its options, each option is a price and a status over a product
 * of its own that carries the photo, and an option out of sale says so in its
 * `contextModifiers` too.
 */

const BASE = "https://merchant-api.ifood.com.br/catalog/v2.0/merchants/m-1";
const TOKEN = { status: 200, body: JSON.stringify({ accessToken: "tok", expiresIn: 3600 }) };
const CATALOG_LIST = { status: 200, body: JSON.stringify([{ catalogId: "cg-default", context: ["DEFAULT"], status: "AVAILABLE" }]) };

/** The homologation test case: a product with one group of two paid extras, each with a photo, one out of sale. */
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
  optionGroups: [
    {
      ref: "extras",
      name: "Adicionais",
      min: 0,
      max: 2,
      options: [
        { ref: "bacon", name: "Bacon", priceCents: 400, available: true, imageUrl: "https://img.test/bacon.png" },
        { ref: "egg", name: "Ovo", priceCents: 250, available: false, imageUrl: "https://img.test/egg.png" },
      ],
    },
  ],
};

/** Each photo's bytes are its file name, so the fake answers each upload with its own path. */
const loadImage = async (url: string): Promise<CatalogueImage | null> => ({ contentType: "image/png", base64: url.split("/").at(-1) ?? "" });

function context(answer: (request: MarketplaceHttpRequest) => MarketplaceHttpResponse) {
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

/** iFood as the fake answers it; `refuse` names the photo files whose upload answers that status. */
function ifood(refuse: Record<string, number> = {}) {
  return (request: MarketplaceHttpRequest): MarketplaceHttpResponse => {
    if (request.url.endsWith("/oauth/token")) return TOKEN;
    if (request.url === `${BASE}/catalogs`) return CATALOG_LIST;
    if (request.method === "GET") return { status: 200, body: JSON.stringify([{ id: "cat-9", name: "Burgers" }]) };
    if (request.url.endsWith("/image/upload")) {
      const file = String((JSON.parse(request.body ?? "{}") as { image?: string }).image).split(",")[1] ?? "";
      const status = refuse[file];
      if (status) return { status, body: JSON.stringify({ message: "refused" }) };
      return { status: 201, body: JSON.stringify({ imagePath: `m-1/${file}` }) };
    }
    return { status: 200, body: "{}" };
  };
}

const uploads = (requests: MarketplaceHttpRequest[]) =>
  requests.filter((request) => request.url.endsWith("/image/upload")).map((request) => String((JSON.parse(request.body ?? "{}") as { image?: string }).image));
const putSent = (requests: MarketplaceHttpRequest[]): boolean => requests.some((request) => request.method === "PUT");
const putBody = (requests: MarketplaceHttpRequest[]) =>
  JSON.parse(requests.find((request) => request.method === "PUT")?.body ?? "null") as Record<string, unknown>;

describe("iFood catalogue, an item with option groups", () => {
  it("PUTs the group, its two options and their products with their photos, and says what each option went out as", async () => {
    const { ctx, requests } = context(ifood());

    const result = await IFOOD_CATALOGUE.publishItem(ctx, ITEM);

    expect(uploads(requests)).toEqual([
      "data:image/png;base64,x.png",
      "data:image/png;base64,bacon.png",
      "data:image/png;base64,egg.png",
    ]);
    const group = ifoodOptionGroupId("pub-1", "extras");
    const bacon = ifoodOptionId("pub-1", "extras", "bacon");
    const egg = ifoodOptionId("pub-1", "extras", "egg");
    expect(putBody(requests)).toEqual({
      item: {
        id: ifoodItemId("pub-1"),
        type: "DEFAULT",
        categoryId: "cat-9",
        status: "AVAILABLE",
        price: { value: 25.5 },
        externalCode: "p-1",
        productId: ifoodProductId("pub-1"),
      },
      products: [
        {
          id: ifoodProductId("pub-1"),
          name: "X-Burger",
          description: "Bun, beef, cheese",
          externalCode: "p-1-product",
          imagePath: "m-1/x.png",
          optionGroups: [{ id: group, min: 0, max: 2, index: 0 }],
        },
        { id: ifoodOptionProductId("pub-1", "bacon"), name: "Bacon", externalCode: "bacon-option", imagePath: "m-1/bacon.png" },
        { id: ifoodOptionProductId("pub-1", "egg"), name: "Ovo", externalCode: "egg-option", imagePath: "m-1/egg.png" },
      ],
      optionGroups: [
        { id: group, name: "Adicionais", status: "AVAILABLE", index: 0, externalCode: "extras", optionGroupType: "DEFAULT", optionIds: [bacon, egg] },
      ],
      options: [
        {
          id: bacon,
          status: "AVAILABLE",
          index: 0,
          productId: ifoodOptionProductId("pub-1", "bacon"),
          price: { value: 4 },
          externalCode: "bacon-choice",
          contextModifiers: [{ catalogContext: "DEFAULT", status: "AVAILABLE", price: { value: 4 }, externalCode: "bacon-choice" }],
        },
        {
          id: egg,
          status: "UNAVAILABLE",
          index: 1,
          productId: ifoodOptionProductId("pub-1", "egg"),
          price: { value: 2.5 },
          externalCode: "egg-choice",
          contextModifiers: [{ catalogContext: "DEFAULT", status: "UNAVAILABLE", price: { value: 2.5 }, externalCode: "egg-choice" }],
        },
      ],
    });
    expect(result).toEqual({
      kind: "published",
      externalId: ifoodItemId("pub-1"),
      sku: "p-1",
      image: { ref: "m-1/x.png", sourceUrl: "https://img.test/x.png" },
      categoryId: "cat-9",
      options: {
        bacon: { imageRef: "m-1/bacon.png", imageSourceUrl: "https://img.test/bacon.png", priceCents: 400, available: true },
        egg: { imageRef: "m-1/egg.png", imageSourceUrl: "https://img.test/egg.png", priceCents: 250, available: false },
      },
    });
  });

  it("reuses the photo iFood holds for an option while it was made from the same URL", async () => {
    const { ctx, requests } = context(ifood());
    const item: CatalogueItemOut = {
      ...ITEM,
      storedImage: { ref: "m-1/x.png", sourceUrl: "https://img.test/x.png" },
      sentOptions: {
        bacon: { imageRef: "m-1/old-bacon.png", imageSourceUrl: "https://img.test/bacon.png", priceCents: 400, available: true },
        egg: { imageRef: "m-1/old-egg.png", imageSourceUrl: "https://img.test/older-egg.png", priceCents: 250, available: true },
      },
    };

    await IFOOD_CATALOGUE.publishItem(ctx, item);

    expect(uploads(requests)).toEqual(["data:image/png;base64,egg.png"]);
    const products = putBody(requests).products as { externalCode: string; imagePath?: string }[];
    expect(products.map((product) => [product.externalCode, product.imagePath])).toEqual([
      ["p-1-product", "m-1/x.png"],
      ["bacon-option", "m-1/old-bacon.png"],
      ["egg-option", "m-1/egg.png"],
    ]);
  });

  it("publishes an option whose photo iFood refuses without it, and says why", async () => {
    const { ctx, requests } = context(ifood({ "egg.png": 413 }));

    const result = await IFOOD_CATALOGUE.publishItem(ctx, ITEM);

    const products = putBody(requests).products as { externalCode: string; imagePath?: string }[];
    expect(products.find((product) => product.externalCode === "egg-option")).not.toHaveProperty("imagePath");
    expect(products.find((product) => product.externalCode === "bacon-option")?.imagePath).toBe("m-1/bacon.png");
    expect(result).toMatchObject({
      kind: "published",
      warning: "IMAGE_TOO_LARGE",
      options: { egg: { imageRef: null, imageSourceUrl: null, priceCents: 250, available: false } },
    });
  });

  it("says the item's own photo refusal first when both are refused", async () => {
    const { ctx } = context(ifood({ "x.png": 422, "egg.png": 413 }));

    const result = await IFOOD_CATALOGUE.publishItem(ctx, ITEM);

    expect(result).toMatchObject({ kind: "published", warning: "IMAGE_REFUSED", image: null });
  });

  it("ends the publish for a retry when an option's upload gets no final answer", async () => {
    const { ctx, requests } = context(ifood({ "bacon.png": 503 }));

    const result = await IFOOD_CATALOGUE.publishItem(ctx, ITEM);

    expect(result.kind).toBe("retry");
    expect(putSent(requests)).toBe(false);
  });

  it("leaves out a group with no options, and states an empty option state for an item with none", async () => {
    const { ctx, requests } = context(ifood());
    const item: CatalogueItemOut = {
      ...ITEM,
      imageUrl: null,
      optionGroups: [{ ref: "empty", name: "Molhos", min: 0, max: 1, options: [] }],
    };

    const result = await IFOOD_CATALOGUE.publishItem(ctx, item);

    const body = putBody(requests);
    expect(body.optionGroups).toEqual([]);
    expect(body.options).toEqual([]);
    expect((body.products as Record<string, unknown>[])[0]).not.toHaveProperty("optionGroups");
    expect(result).toMatchObject({ kind: "published", options: {} });
  });

  it("gives an option a code apart from an item's: a product sold alone and offered as another's extra does not collide", async () => {
    const { ctx, requests } = context(ifood());
    const item: CatalogueItemOut = {
      ...ITEM,
      imageUrl: null,
      optionGroups: [{ ref: "extras", name: "Adicionais", min: 0, max: 1, options: [{ ref: "p-2", name: "Fritas", priceCents: 900, available: true, imageUrl: null }] }],
    };

    await IFOOD_CATALOGUE.publishItem(ctx, item);

    const body = putBody(requests);
    const option = (body.options as { externalCode: string; contextModifiers: { externalCode: string }[] }[])[0];
    const codes = (body.products as { externalCode: string }[]).map((product) => product.externalCode);
    expect([option?.externalCode, option?.contextModifiers[0]?.externalCode]).toEqual(["p-2-choice", "p-2-choice"]);
    expect(codes).toEqual(["p-1-product", "p-2-option"]);
    // p-2 published as an item of its own goes out as "p-2" with its product "p-2-product".
    expect([...codes, option?.externalCode]).not.toContain("p-2");
    expect([...codes, option?.externalCode]).not.toContain("p-2-product");
  });

  it("free choices go out at price 0, a required group with min 1", async () => {
    const { ctx, requests } = context(ifood());
    const item: CatalogueItemOut = {
      ...ITEM,
      imageUrl: null,
      optionGroups: [
        {
          ref: "point",
          name: "Ponto da carne",
          min: 1,
          max: 1,
          options: [
            { ref: "rare", name: "Mal passado", priceCents: 0, available: true, imageUrl: null },
            { ref: "well", name: "Bem passado", priceCents: 0, available: true, imageUrl: null },
          ],
        },
      ],
    };

    await IFOOD_CATALOGUE.publishItem(ctx, item);

    const body = putBody(requests);
    expect(uploads(requests)).toEqual([]);
    expect((body.products as { optionGroups?: unknown }[])[0]?.optionGroups).toEqual([
      { id: ifoodOptionGroupId("pub-1", "point"), min: 1, max: 1, index: 0 },
    ]);
    expect((body.options as { price: unknown }[]).map((option) => option.price)).toEqual([{ value: 0 }, { value: 0 }]);
  });
});

describe("iFood catalogue, an item's option groups read back", () => {
  it("reads what the publish sent as the same groups, prices, photos and availability (a round trip through the catalogue read)", async () => {
    const { ctx, requests } = context(ifood());
    await IFOOD_CATALOGUE.publishItem(ctx, ITEM);
    const sent = putBody(requests);

    // iFood answers the category's items with the four lists the PUT wrote (measured 2026-12-18).
    const read = await IFOOD_CATALOGUE_READER.read({
      http: async (request) => {
        if (request.url.endsWith("/oauth/token")) return TOKEN;
        if (request.url === `${BASE}/catalogs`) return CATALOG_LIST;
        if (request.url === `${BASE}/catalogs/cg-default/categories`) return { status: 200, body: JSON.stringify([{ id: "cat-9", name: "Burgers", status: "AVAILABLE" }]) };
        if (request.url === `${BASE}/categories/cat-9/items`) return { status: 200, body: JSON.stringify({ categoryId: "cat-9", ...sent, items: [sent.item] }) };
        return { status: 404, body: "{}" };
      },
      credentials: ctx.credentials,
      environment: ctx.environment,
      tokens: new Map(),
      now: ctx.now,
      externalMerchantId: "m-1",
    });

    expect(read.kind).toBe("snapshot");
    const item = read.kind === "snapshot" ? read.snapshot.categories[0]?.items[0] : undefined;
    expect(item).toMatchObject({ name: "X-Burger", priceCents: 2550, warnings: [] });
    expect(item?.optionGroups).toEqual([
      {
        externalId: ifoodOptionGroupId("pub-1", "extras"),
        externalCode: "extras",
        name: "Adicionais",
        min: 0,
        max: 2,
        available: true,
        options: [
          {
            externalId: ifoodOptionId("pub-1", "extras", "bacon"),
            externalCode: "bacon-choice",
            name: "Bacon",
            description: null,
            priceDeltaCents: 400,
            photoUrl: `${IFOOD_IMAGE_BASE_URL}m-1/bacon.png`,
            available: true,
          },
          {
            externalId: ifoodOptionId("pub-1", "extras", "egg"),
            externalCode: "egg-choice",
            name: "Ovo",
            description: null,
            priceDeltaCents: 250,
            photoUrl: `${IFOOD_IMAGE_BASE_URL}m-1/egg.png`,
            available: false,
          },
        ],
      },
    ]);
  });
});
