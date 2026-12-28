import { describe, expect, it } from "vitest";

import { fakeIfoodMenu, pathOf, type FakeMenuItem } from "../../__tests__/fake-ifood-menu";
import type { MarketplaceHttpResponse } from "../../core/adapter";
import type { CatalogueCallContext } from "../../core/catalogue-port";
import { IFOOD_CATALOGUE } from "../catalogue";

/**
 * A withdraw on iFood is done only when iFood shows the item off (FUT-8497):
 * the PATCH answers 200 for an id iFood does not have, so the item is read back.
 */

const OURS: FakeMenuItem = { id: "it-1", status: "AVAILABLE", externalCode: "p-1" };
const NEIGHBOUR: FakeMenuItem = { id: "it-2", status: "AVAILABLE", externalCode: "p-2" };
const REF = { ref: "pub-1", productId: "p-1", externalId: "it-1", categoryId: "cat-1" };
const NO_CATEGORY = { ref: "pub-1", productId: "p-1", externalId: "it-1" };

const PATCH = "PATCH items/status";
const LIST = "GET categories/cat-1/items";
const WHOLE_MENU = ["GET catalogs", "GET catalogs/cg-default/categories"];

function withdrawOn(fake: ReturnType<typeof fakeIfoodMenu>, item: typeof REF | typeof NO_CATEGORY = REF) {
  const ctx: CatalogueCallContext = {
    http: fake.http,
    credentials: { clientId: "app-id", clientSecret: "app-secret", webhookSecret: null },
    environment: "SANDBOX",
    tokens: new Map(),
    now: new Date("2026-12-24T12:00:00.000Z"),
    externalMerchantId: "m-1",
    loadImage: async () => null,
    category: (_name, resolve) => resolve(),
    forgetCategory: async () => undefined,
  };
  return IFOOD_CATALOGUE.withdrawItem(ctx, item);
}

/** The fake answers every item list with this. */
function answeringLists(answer: MarketplaceHttpResponse | Error) {
  const ifood = fakeIfoodMenu({ "cat-1": [{ ...OURS }] });
  ifood.before = (request) => {
    if (!pathOf(request).startsWith("categories/")) return undefined;
    if (answer instanceof Error) throw answer;
    return answer;
  };
  return ifood;
}

describe("iFood withdraw, read back", () => {
  it("is done when the category shows the item UNAVAILABLE, at one extra call", async () => {
    const fake = fakeIfoodMenu({ "cat-1": [{ ...OURS }, NEIGHBOUR], "cat-2": [] });

    expect(await withdrawOn(fake)).toEqual({ kind: "accepted" });
    expect(fake.calls()).toEqual([PATCH, LIST]);
  });

  it("is done when no category has the item, once the whole menu says so", async () => {
    const fake = fakeIfoodMenu({ "cat-1": [NEIGHBOUR], "cat-2": [] });

    expect(await withdrawOn(fake)).toEqual({ kind: "accepted" });
    expect(fake.calls()).toEqual([PATCH, LIST, ...WHOLE_MENU, LIST, "GET categories/cat-2/items"]);
  });

  it("is not done while the read still shows the item on sale, and is on the next try", async () => {
    const fake = fakeIfoodMenu({ "cat-1": [{ ...OURS }] });
    fake.lagReads = 1;

    expect(await withdrawOn(fake)).toEqual({ kind: "retry", unconfirmed: true, reason: "iFood still shows item it-1 of p-1 on sale" });
    expect(fake.calls()).toEqual([PATCH, LIST]);
    expect(await withdrawOn(fake)).toEqual({ kind: "accepted" });
  });

  it("is not done while another item with the same external code is on sale in the category", async () => {
    const fake = fakeIfoodMenu({ "cat-1": [{ ...OURS }, { ...NEIGHBOUR, externalCode: "p-1" }] });

    expect(await withdrawOn(fake)).toMatchObject({ kind: "retry", unconfirmed: true, reason: expect.stringContaining("it-2") });
  });

  it("reads the whole menu when the category lists only another item with our code, paused: ours was not seen", async () => {
    const twin: FakeMenuItem = { ...NEIGHBOUR, externalCode: "p-1", status: "UNAVAILABLE" };
    const fake = fakeIfoodMenu({ "cat-1": [twin], "cat-2": [{ id: "it-9", status: "AVAILABLE", externalCode: "p-1" }] });

    expect(await withdrawOn(fake)).toMatchObject({ kind: "retry", unconfirmed: true, reason: expect.stringContaining("it-9") });
    expect(fake.calls()).toEqual([PATCH, LIST, ...WHOLE_MENU, LIST, "GET categories/cat-2/items"]);

    fake.item("it-9")!.status = "UNAVAILABLE";
    expect(await withdrawOn(fake)).toEqual({ kind: "accepted" });
  });

  it("LIMIT: with our own item listed off, another with our code on sale in another category is not looked for", async () => {
    const fake = fakeIfoodMenu({ "cat-1": [{ ...OURS }], "cat-2": [{ ...NEIGHBOUR, externalCode: "p-1" }] });

    expect(await withdrawOn(fake)).toEqual({ kind: "accepted" });
    expect(fake.calls()).toEqual([PATCH, LIST]);
    expect(fake.item("it-2")?.status).toBe("AVAILABLE");
  });

  it("is not done while the category lists our id twice and one of them is on sale", async () => {
    const fake = fakeIfoodMenu({ "cat-1": [{ ...OURS }, { ...OURS }] });

    expect(await withdrawOn(fake)).toMatchObject({ kind: "retry", unconfirmed: true, reason: expect.stringContaining("it-1") });
    expect(fake.menu["cat-1"]?.map((item) => item.status)).toEqual(["UNAVAILABLE", "AVAILABLE"]);
  });

  it("knows our item by its id when the store changed its external code on iFood", async () => {
    const fake = fakeIfoodMenu({ "cat-1": [{ ...OURS, externalCode: "edited" }] });
    fake.lagReads = 1;

    expect(await withdrawOn(fake)).toMatchObject({ kind: "retry", unconfirmed: true, reason: expect.stringContaining("it-1") });
    expect(await withdrawOn(fake)).toEqual({ kind: "accepted" });
    expect(fake.calls()).toEqual([PATCH, LIST, PATCH, LIST]);
  });

  it("is done when the other item with the same external code is paused too", async () => {
    const fake = fakeIfoodMenu({ "cat-1": [{ ...OURS }, { ...NEIGHBOUR, externalCode: "p-1", status: "UNAVAILABLE" }] });

    expect(await withdrawOn(fake)).toEqual({ kind: "accepted" });
  });

  it.each([
    ["a 5xx", { status: 503, body: "busy" }],
    ["a 429", { status: 429, body: "slow down" }],
    ["a 403", { status: 403, body: "no" }],
    ["a timeout", new Error("timed out after 10000 ms")],
    ["a 200 that is not a list", { status: 200, body: JSON.stringify({ data: [] }) }],
    ["a 200 that is not JSON", { status: 200, body: "<html>" }],
    ["a list with an item it cannot read", { status: 200, body: JSON.stringify({ items: [{ id: "it-1", status: "UNAVAILABLE", name: "Ours" }, { status: "AVAILABLE" }] }) }],
  ])("is not done when the read answers %s", async (_what, answer) => {
    const menu = answeringLists(answer);

    expect(await withdrawOn(menu)).toMatchObject({ kind: "retry", unconfirmed: true });
    expect(menu.calls()).toEqual([PATCH, LIST]);
  });

  it("looks over the whole menu when the category is gone: the item may be in another", async () => {
    const moved = fakeIfoodMenu({ "cat-2": [{ id: "it-9", status: "AVAILABLE", externalCode: "p-1" }] });
    expect(await withdrawOn(moved)).toMatchObject({ kind: "retry", unconfirmed: true, reason: expect.stringContaining("it-9") });
    expect(moved.calls()).toEqual([PATCH, LIST, ...WHOLE_MENU, "GET categories/cat-2/items"]);

    expect(await withdrawOn(fakeIfoodMenu({ "cat-2": [NEIGHBOUR] }))).toEqual({ kind: "accepted" });
  });

  it("finds an item that left the category it was last sent into", async () => {
    const fake = fakeIfoodMenu({ "cat-1": [NEIGHBOUR], "cat-2": [{ ...OURS }] });

    expect(await withdrawOn(fake)).toEqual({ kind: "accepted" });
    expect(fake.item("it-1")?.status).toBe("UNAVAILABLE");

    fake.lagReads = 3;
    fake.item("it-1")!.status = "AVAILABLE";
    expect(await withdrawOn(fake)).toMatchObject({ kind: "retry", unconfirmed: true });
  });

  it("reads the whole menu when the row does not say the category", async () => {
    const fake = fakeIfoodMenu({ "cat-1": [{ ...OURS }] });

    expect(await withdrawOn(fake, NO_CATEGORY)).toEqual({ kind: "accepted" });
    expect(fake.calls()).toEqual([PATCH, ...WHOLE_MENU, LIST]);
  });

  it.each([
    ["the menu cannot be read", "catalogs", { status: 503, body: "busy" }],
    ["one category of the menu cannot be read", "categories/cat-1/items", { status: 200, body: "{}" }],
  ])("is not done when the category is unknown and %s", async (_what, path, answer) => {
    const menu = fakeIfoodMenu({ "cat-1": [], "cat-2": [] });
    menu.before = (request) => (pathOf(request) === path ? answer : undefined);

    expect(await withdrawOn(menu, NO_CATEGORY)).toMatchObject({ kind: "retry", unconfirmed: true });
  });

  it("reads back a 404 on the PATCH too: another item may still sell the product", async () => {
    const fake = fakeIfoodMenu({ "cat-1": [{ ...NEIGHBOUR, externalCode: "p-1" }] });
    fake.before = (request) => (request.method === "PATCH" ? { status: 404, body: "not found" } : undefined);

    expect(await withdrawOn(fake)).toMatchObject({ kind: "retry", unconfirmed: true });
    fake.menu["cat-1"] = [];
    expect(await withdrawOn(fake)).toEqual({ kind: "accepted" });
  });

  it.each([
    [{ status: 400, body: "bad id" }, { kind: "refused", status: 400, message: "bad id" }],
    [{ status: 503, body: "busy" }, { kind: "retry", reason: "status 503: busy" }],
  ])("reads nothing when iFood did not take the PATCH (%o)", async (answer, expected) => {
    const menu = fakeIfoodMenu({ "cat-1": [{ ...OURS }] });
    menu.before = (request) => (request.method === "PATCH" ? answer : undefined);

    expect(await withdrawOn(menu)).toEqual(expected);
    expect(menu.calls()).toEqual([PATCH]);
  });
});
