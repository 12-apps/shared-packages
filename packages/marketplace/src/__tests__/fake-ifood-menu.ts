import type { MarketplaceHttpRequest, MarketplaceHttpResponse } from "../core/adapter";

/**
 * iFood's catalogue as a small stateful fake (FUT-8497): categories holding
 * items, a `PUT /items` that places one, a `PATCH /items/status` that answers
 * 200 even for an id it does not have (as iFood does), and `GET
 * /categories/{id}/items` in the shape measured on the test merchant on
 * 2026-12-24, paused items included.
 */
export interface FakeMenuItem {
  id: string;
  status: "AVAILABLE" | "UNAVAILABLE";
  externalCode: string;
}

const respond = (status: number, body: unknown): MarketplaceHttpResponse => ({ status, body: JSON.stringify(body) });

type Before = (request: MarketplaceHttpRequest) => MarketplaceHttpResponse | undefined | void | Promise<MarketplaceHttpResponse | undefined | void>;

export function fakeIfoodMenu(menu: Record<string, FakeMenuItem[]> = { "cat-1": [] }) {
  const requests: MarketplaceHttpRequest[] = [];
  const fake = {
    menu,
    requests,
    /** Runs before a request is applied; what it answers is the answer. */
    before: undefined as Before | undefined,
    /** How many item lists still show the menu as it was before the last status PATCH. */
    lagReads: 0,
    http: async (request: MarketplaceHttpRequest): Promise<MarketplaceHttpResponse> => {
      requests.push(request);
      return (await fake.before?.(request)) ?? answer(request);
    },
    /** Every catalogue call made, as `METHOD path` under the merchant. */
    calls: () => requests.filter((request) => request.url.includes("/catalog/")).map((request) => `${request.method} ${pathOf(request)}`),
    item: (id: string) => Object.values(fake.menu).flat().find((item) => item.id === id),
  };
  const lagged = { menu: structuredClone(menu) };

  const listOf = (categoryId: string): MarketplaceHttpResponse => {
    const lagging = fake.lagReads > 0;
    if (lagging) fake.lagReads -= 1;
    const items = (lagging ? lagged.menu : fake.menu)[categoryId];
    if (!items) return respond(404, { code: "NotFound" });
    return respond(200, {
      categoryId,
      items: items.map((item) => ({ ...item, categoryId, price: { value: 25 }, productId: `${item.id}-product` })),
      products: items.map((item) => ({ id: `${item.id}-product`, name: `Item ${item.id}`, externalCode: `${item.externalCode}-product` })),
      optionGroups: [],
      options: [],
    });
  };

  const place = (body: { item: FakeMenuItem & { categoryId: string } }): void => {
    const { id, externalCode, categoryId, status } = body.item;
    for (const [category, items] of Object.entries(fake.menu)) fake.menu[category] = items.filter((item) => item.id !== id);
    fake.menu[categoryId] = [...(fake.menu[categoryId] ?? []), { id, externalCode, status }];
  };

  const setStatus = (body: { itemId: string; status: FakeMenuItem["status"] }): void => {
    lagged.menu = structuredClone(fake.menu);
    const item = fake.item(body.itemId);
    if (item) item.status = body.status;
  };

  const answer = (request: MarketplaceHttpRequest): MarketplaceHttpResponse => {
    if (request.url.endsWith("/oauth/token")) return respond(200, { accessToken: "tok", expiresIn: 3600 });
    const path = pathOf(request);
    if (path === "catalogs") return respond(200, [{ catalogId: "cg-default", context: ["DEFAULT"], status: "AVAILABLE" }]);
    if (path === "catalogs/cg-default/categories") return respond(200, Object.keys(fake.menu).map((id) => ({ id, name: `Name of ${id}`, status: "AVAILABLE" })));
    const listed = /^categories\/([^/]+)\/items$/u.exec(path)?.[1];
    if (listed) return listOf(decodeURIComponent(listed));
    if (path === "items") place(JSON.parse(request.body ?? "{}"));
    if (path === "items/status") setStatus(JSON.parse(request.body ?? "{}"));
    return respond(200, {});
  };
  return fake;
}

/** The path under the merchant: `items/status`, `categories/cat-1/items`. */
export const pathOf = (request: MarketplaceHttpRequest): string => request.url.split("/merchants/")[1]?.split("/").slice(1).join("/") ?? "";
