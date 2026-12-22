import { describe, expect, it } from "vitest";

import type { MarketplaceHttpRequest, MarketplaceHttpResponse } from "../../core/adapter";
import { stableUuid } from "../../core/catalogue-ids";
import type { CatalogueCallContext, CatalogueMenuEntry } from "../../core/catalogue-port";
import type { OpenDeliveryDialect } from "../client";
import { openDeliveryMenuDocument, openDeliveryMerchantUpdate } from "../merchant";

/**
 * The merchant half of Open Delivery that an adapter shares (FUT-4768): the
 * menu part of the `Merchant` document the host serves, and the update that
 * makes the marketplace read it again (Keeta's catalogue is built on both).
 */

const entry = (productId: string, categoryName: string, priceCents: number): CatalogueMenuEntry => ({
  ref: `pub-${productId}`,
  productId,
  externalId: null,
  name: productId.toUpperCase(),
  description: null,
  imageUrl: productId === "p-1" ? "https://img.test/p1.png" : null,
  categoryName,
  priceCents,
  storedImage: null,
});

const BASE = "https://od.example.test";
const DIALECT: OpenDeliveryDialect = {
  provider: "OTHER",
  name: "Other",
  bases: { SANDBOX: BASE, PRODUCTION: BASE },
  tokenGrant: () => ({ contentType: "application/json", body: "{}" }),
  serialize: (body) => JSON.stringify(body),
};

describe("the menu document", () => {
  it("lists every published item under its category, its price on the offer", () => {
    const document = openDeliveryMenuDocument({
      externalMerchantId: "m-1",
      entries: [entry("p-1", "Burgers", 2500), entry("p-2", "Drinks", 600), entry("p-3", "Burgers", 3100)],
      options: { menuName: "Menu", currency: "XTS" },
    });

    expect(document.menus).toEqual([
      {
        id: stableUuid("m-1:menu"),
        name: "Menu",
        externalCode: "menu",
        categoryId: [stableUuid("m-1:category:Burgers"), stableUuid("m-1:category:Drinks")],
      },
    ]);
    expect(document.categories.map((category) => [category.name, category.index, category.itemOfferId.length])).toEqual([
      ["Burgers", 0, 2],
      ["Drinks", 1, 1],
    ]);
    expect(document.items[0]).toEqual({
      id: stableUuid("pub-p-1:item"),
      name: "P-1",
      description: "",
      externalCode: "p-1",
      status: "AVAILABLE",
      unit: "UN",
      image: { URL: "https://img.test/p1.png" },
    });
    expect(document.items[1]).not.toHaveProperty("image");
    expect(document.itemOffers[2]).toEqual({
      id: stableUuid("pub-p-3:offer"),
      itemId: stableUuid("pub-p-3:item"),
      index: 2,
      status: "AVAILABLE",
      price: { value: 31, originalValue: 31, currency: "XTS" },
    });
  });
});

describe("telling the marketplace the menu changed", () => {
  function context(answer: MarketplaceHttpResponse) {
    const recorded: MarketplaceHttpRequest[] = [];
    const ctx: CatalogueCallContext = {
      http: async (request) => {
        recorded.push(request);
        return request.url.endsWith("/oauth/token")
          ? { status: 200, body: JSON.stringify({ access_token: "tok", expires_in: 3600 }) }
          : answer;
      },
      credentials: { clientId: "app-id", clientSecret: "app-secret", webhookSecret: null },
      environment: "SANDBOX",
      tokens: new Map(),
      now: new Date("2026-11-13T12:00:00.000Z"),
      externalMerchantId: "m-1",
      loadImage: async () => null,
      category: (_name, resolve) => resolve(),
      forgetCategory: async () => undefined,
    };
    return { ctx, requests: recorded };
  }

  const update = { path: "/v1/merchantUpdate" };

  it("POSTs merchantUpdate with no body; 204 is done", async () => {
    const { ctx, requests } = context({ status: 204, body: "" });

    expect(await openDeliveryMerchantUpdate(ctx, DIALECT, update)).toEqual({ kind: "accepted" });
    expect(requests.at(-1)).toEqual({ method: "POST", url: `${BASE}/v1/merchantUpdate`, headers: { Authorization: "Bearer tok" } });
  });

  it("answers a 503 as a retry and a 404 as a refusal", async () => {
    expect((await openDeliveryMerchantUpdate(context({ status: 503, body: "" }).ctx, DIALECT, update)).kind).toBe("retry");
    expect((await openDeliveryMerchantUpdate(context({ status: 404, body: "no merchant" }).ctx, DIALECT, update)).kind).toBe("refused");
  });
});
