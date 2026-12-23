import { describe, expect, it } from "vitest";

import type { HostCategory } from "../core/category-sync-port";
import { BURGER, FIRST, MERCHANT, ask, asks, categoryRows, changes, latest, mount, publish, run, stateOf, stored, type Answer } from "./category-sync-fixture";
import type { FakeCategory } from "./fake-ifood-categories";
import { NOW, TENANT } from "./harness";

/**
 * The edges of the category sync (FUT-7684): what belongs to another store,
 * what a refusal leaves behind, and what iFood's category list may answer.
 */

const LANCHES: HostCategory = { id: "hc-1", name: "Lanches" };
const HELD: FakeCategory = { id: "cat-1", name: "Burgers" };
const ROW = { hostCategoryId: "hc-1", name: "Burgers", externalId: "cat-1" };
const OTHER_STORE = "tenant-2";
const NO_PORT = { categories: undefined };

const refuse = (status: number, message: string) => ({ status, body: JSON.stringify({ message }) });

/** iFood refuses the name `refused`, and takes the others. */
const refusesName = (refused: string): Answer => (request) =>
  request.method === "PATCH" && request.body?.includes(refused) ? refuse(400, "name not allowed") : null;

/** Another store's ask, answered long before this one's. */
const answeredElsewhere = (state: string) => ({ id: "ask-other", clientId: OTHER_STORE, provider: "IFOOD", state, requestedAt: NOW, claimedAt: null, freedNames: [] });

describe("another store", () => {
  it("does not keep this one from the category iFood has, under the same id", async () => {
    const { h, ifood } = await mount({ host: [{ id: "hc-1", name: "Burgers" }], held: [{ ...HELD }] });
    stored(h, { ...ROW, clientId: OTHER_STORE, hostCategoryId: "hc-7" });

    expect(await publish(h)).toMatchObject({ kind: "done" });

    expect(ifood.posts()).toEqual([]);
    expect(categoryRows(h).find((row) => row.clientId === TENANT)).toMatchObject({ externalId: "cat-1" });
  });

  it("says nothing about this one's names, whatever ids they share", async () => {
    const { h } = await mount({ host: [{ id: "hc-1", name: "Burgers" }], held: [{ ...HELD }] });
    stored(h, { ...ROW, clientId: OTHER_STORE, name: "Pizzas" });
    await publish(h);

    expect((await changes(h)) ?? []).toEqual([]);
  });

  it("keeps its answered ask when this one's is given up on", async () => {
    const { h } = await mount({ host: [LANCHES], held: [{ ...HELD }] });
    stored(h, { ...ROW });
    h.memory.tables.marketplaceCatalogueCategorySync.rows.push(answeredElsewhere("SENT"));
    await ask(h);
    h.setNow(new Date(NOW.getTime() + 25 * 60 * 60_000));

    expect(await h.engine.sweepOutbound()).toMatchObject({ givenUp: 1 });

    expect(await stateOf(h)).toMatchObject({ state: "FAILED", failureCode: "UNANSWERED" });
    expect((await h.engine.categorySyncState(OTHER_STORE))[0]).toMatchObject({ state: "SENT" });
  });

  it("with an ask still owed does not make a run of this one's answered ask wait", async () => {
    const { h } = await mount({ host: [LANCHES], held: [{ ...HELD }] });
    stored(h, { ...ROW });
    h.memory.tables.marketplaceCatalogueCategorySync.rows.push(answeredElsewhere("SENDING"));
    await ask(h);
    await run(h);

    expect(await run(h, FIRST)).toEqual({ kind: "skipped", reason: "already SENT" });
  });
});

describe("a rename iFood refused", () => {
  it("leaves the name it had as known, so renaming back has nothing to send", async () => {
    const host = [{ ...LANCHES }];
    const { h, items } = await mount({ host, held: [{ ...HELD }], answer: refusesName("Lanches") });
    await publish(h);
    items["p-1"]!.categoryName = "Lanches";
    await ask(h);
    expect(await run(h)).toEqual({ kind: "failed", code: "REFUSED" });
    expect(categoryRows(h)).toMatchObject([{ name: "Burgers", externalId: "cat-1", renameSentAt: null }]);

    host[0]!.name = "Burgers";
    items["p-1"]!.categoryName = "Burgers";
    expect((await changes(h)) ?? []).toEqual([]);
  });
});

describe("a category created again", () => {
  it("has a known name, whatever rename was still unanswered on the one before it", async () => {
    const { h } = await mount({ host: [{ id: "hc-1", name: "Burgers" }], held: [] });
    stored(h, { ...ROW, externalId: null, renameSentAt: NOW });

    expect(await publish(h)).toMatchObject({ kind: "done" });

    expect(categoryRows(h)).toMatchObject([{ name: "Burgers", externalId: "cat-created-1", renameSentAt: null }]);
  });
});

describe("a store whose names could not be checked", () => {
  it("is told of in the log, and the publish stands", async () => {
    const { h, items } = await mount({
      host: [],
      held: [{ ...HELD }],
      options: { categories: { list: () => Promise.reject(new Error("the menu is down")) } },
    });
    stored(h, { ...ROW });
    items["p-1"]!.categoryName = "Lanches";

    expect(await publish(h)).toMatchObject({ kind: "done" });

    expect(h.logged).toContainEqual({ level: "error", message: `marketplace.categories: IFOOD of ${TENANT}: whether its names are behind could not be read` });
  });
});

describe("the last attempt with no answer", () => {
  it("is told of in the log, with why", async () => {
    const { h } = await mount({ host: [LANCHES], held: [{ ...HELD }], answer: (request) => (request.method === "PATCH" ? refuse(503, "down") : null) });
    stored(h, { ...ROW });
    await ask(h);

    expect(await run(h)).toMatchObject({ kind: "owed" });

    expect(h.logged).toContainEqual({ level: "error", message: expect.stringContaining(`marketplace.categories: IFOOD of ${TENANT} left to the sweep: Burgers: `) });
  });
});

describe("a token iFood refuses", () => {
  it.each([
    ["for the rename", ["PATCH"]],
    ["for the list read after a refused rename", ["GET"]],
  ])("%s leaves the ask owed, with that as the reason", async (_when, unauthorized) => {
    const { h } = await mount({
      host: [LANCHES],
      held: [{ ...HELD }],
      answer: (request) => {
        if (!request.url.includes("/categories")) return null;
        return unauthorized.includes(request.method) ? refuse(401, "expired") : refuse(400, "name not allowed");
      },
    });
    stored(h, { ...ROW });
    await ask(h);

    expect(await run(h)).toEqual({ kind: "owed", reason: "Burgers: iFood refused the token" });
  });
});

describe("iFood's category list", () => {
  it("may hold an empty entry", async () => {
    const list = JSON.stringify([null, HELD]);
    const { h, ifood } = await mount({
      host: [{ id: "hc-1", name: "Burgers" }],
      held: [{ ...HELD }],
      answer: (request) => (request.method === "GET" && request.url.endsWith("/categories") ? { status: 200, body: list } : null),
    });

    expect(await publish(h)).toMatchObject({ kind: "done" });

    expect(ifood.posts()).toEqual([]);
    expect(categoryRows(h)).toMatchObject([{ externalId: "cat-1" }]);
  });
});

/** Without the port, as before the category sync. */
describe("an item iFood refuses, on a host with no categories port", () => {
  const refusesItem = (request: { method: string; url: string }) => request.method === "PUT" && request.url.endsWith("/items");

  it("keeps its category when iFood's list cannot be read", async () => {
    const { h } = await mount({
      host: [],
      held: [{ ...HELD }],
      answer: (request) => {
        if (refusesItem(request)) return refuse(400, "price not allowed");
        return request.url.endsWith("/categories") ? refuse(500, "down") : null;
      },
      options: NO_PORT,
    });
    stored(h, { ...ROW });

    expect(await publish(h)).toMatchObject({ kind: "failed" });

    expect(categoryRows(h)).toMatchObject([{ name: "Burgers", externalId: "cat-1" }]);
  });

  it("lets go of its category when iFood's has another name", async () => {
    const { h } = await mount({
      host: [],
      held: [{ id: "cat-1", name: "Renamed on the portal" }],
      answer: (request) => (refusesItem(request) ? refuse(400, "price not allowed") : null),
      options: NO_PORT,
    });
    stored(h, { ...ROW });

    expect(await publish(h)).toMatchObject({ kind: "failed" });

    expect(categoryRows(h)[0]?.externalId).not.toBe("cat-1");
  });
});

describe("a host with no category table", () => {
  it("publishes, finding iFood's category each time", async () => {
    const { h, ifood } = await mount({ host: [], held: [{ ...HELD }], options: NO_PORT });
    delete (h.memory.db as { marketplaceCatalogueCategory?: unknown }).marketplaceCatalogueCategory;

    expect(await publish(h)).toMatchObject({ kind: "done" });

    expect(ifood.posts()).toEqual([]);
    expect(asks(h)).toEqual([]);
  });
});

describe("a published photo", () => {
  it("is kept with the address it came from, so it is not sent again", async () => {
    const { h, ifood } = await mount({
      host: [],
      held: [{ ...HELD }],
      items: { "p-1": { ...BURGER, imageUrl: "https://img.test/burger.png" } },
      answer: (request) => (request.url.endsWith("image/upload") ? { status: 200, body: JSON.stringify({ imagePath: "m/burger.png" }) } : null),
      options: {
        catalogue: {
          items: async (_clientId, ids) => new Map(ids.map((id) => [id, { ...BURGER, imageUrl: "https://img.test/burger.png" }])),
          image: async () => ({ contentType: "image/png", base64: "aGk=" }),
        },
      },
    });

    await publish(h);

    expect(latest(h.memory.tables.marketplaceCataloguePublication.rows)).toMatchObject({ imageRef: "m/burger.png", imageSourceUrl: "https://img.test/burger.png" });
    expect(ifood.http.requests.filter(({ url }) => url.endsWith("image/upload"))).toHaveLength(1);
  });
});
