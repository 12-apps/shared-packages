import { describe, expect, it } from "vitest";

import type { CatalogueItem } from "../core/catalogue-port";
import { BURGER, FIRST, LAST, MERCHANT, ask, asks, categoryRows, changes, mount, publish, run, stateOf, stored, type Answer } from "./category-sync-fixture";
import { NOW, TENANT, type Harness } from "./harness";

/**
 * What the engine believes iFood calls a category (FUT-7684, round 1): a name
 * is iFood's only once iFood answered it, and a name that differs from the
 * host's is asked for again, whoever finds it.
 */

const LANCHES: CatalogueItem = { ...BURGER, categoryName: "Lanches" };

/** The store saves its connection: on or off, as the settings screen does. */
const save = (h: Harness, enabled: boolean) =>
  h.engine.saveIntegration({ clientId: TENANT, provider: "IFOOD", enabled, externalMerchantId: MERCHANT, autoAccept: false });

describe("a publish holding an older name than the row", () => {
  it("never drops the id another publish stored between its read of the row and its reset", async () => {
    const { h, ifood, items } = await mount({ host: [{ id: "hc-1", name: "Lanches" }], held: [{ id: "cat-1", name: "Burgers" }] });
    items["p-1"] = LANCHES;
    stored(h, { hostCategoryId: "hc-1", name: "Burgers", claimedAt: NOW });
    const table = h.memory.tables.marketplaceCatalogueCategory;
    const findFirst = table.findFirst.bind(table);
    const reads = { made: 0 };
    table.findFirst = async (args: unknown) => {
      const row = await findFirst(args);
      const seen = row && { ...(row as object) };
      reads.made += 1;
      // The publish that held the claim stores its id right after this one read the row.
      if (reads.made === 1) Object.assign(categoryRows(h)[0]!, { externalId: "cat-1", claimedAt: null });
      return seen;
    };

    expect(await publish(h)).toMatchObject({ kind: "done" });

    expect(ifood.posts()).toEqual([]);
    expect(categoryRows(h)).toMatchObject([{ externalId: "cat-1" }]);
  });
});

describe("a rename whose answer was lost", () => {
  it("leaves the old name unconfirmed: renamed back, the next sync still sends it", async () => {
    const answers = { lost: 0 };
    const host = [{ id: "hc-1", name: "Lanches" }];
    const { h, ifood } = await mount({
      host,
      held: [{ id: "cat-1", name: "Burgers" }],
      answer: (request) => {
        if (request.method !== "PATCH" || answers.lost > 0) return null;
        answers.lost += 1;
        // iFood took the name, and its answer never came.
        ifood.merchants[MERCHANT]![0]!.name = "Lanches";
        throw new Error("timeout");
      },
    });
    stored(h, { hostCategoryId: "hc-1", name: "Burgers", externalId: "cat-1" });
    await ask(h);
    expect(await run(h, LAST)).toMatchObject({ kind: "owed" });

    h.clock.at = new Date(NOW.getTime() + 60_000);
    host[0] = { id: "hc-1", name: "Burgers" };
    await ask(h);

    expect(await run(h)).toEqual({ kind: "done", renamed: 1 });
    expect(ifood.merchants[MERCHANT]).toEqual([{ id: "cat-1", name: "Burgers" }]);
    // Confirmed now: one more sync has nothing to send.
    h.clock.at = new Date(NOW.getTime() + 120_000);
    await ask(h);
    expect(await run(h)).toEqual({ kind: "done", renamed: 0 });
  });

  it("stays unconfirmed through a refusal of the next name", async () => {
    const patches = { sent: 0 };
    const host = [{ id: "hc-1", name: "Lanches" }];
    const { h, ifood } = await mount({
      host,
      held: [{ id: "cat-1", name: "Burgers" }],
      answer: (request) => {
        if (request.method !== "PATCH") return null;
        patches.sent += 1;
        if (patches.sent === 1) throw new Error("timeout");
        return patches.sent === 2 ? { status: 400, body: '{"message":"no"}' } : null;
      },
    });
    stored(h, { hostCategoryId: "hc-1", name: "Burgers", externalId: "cat-1" });
    await ask(h);
    expect(await run(h, LAST)).toMatchObject({ kind: "owed" });
    expect(await run(h, LAST)).toMatchObject({ kind: "failed", code: "REFUSED" });

    host[0] = { id: "hc-1", name: "Burgers" };
    h.clock.at = new Date(NOW.getTime() + 60_000);
    await ask(h);
    expect(await run(h)).toEqual({ kind: "done", renamed: 1 });
    expect(ifood.patches()).toHaveLength(3);
  });
});

describe("a publish that ends up holding a name the host no longer has", () => {
  it.each([
    ["creates the category", false],
    ["finds the row there with no id", true],
  ])("asks for the sync when it %s and the store renamed it meanwhile", async (_label, rowThere) => {
    const host = [{ id: "hc-1", name: "Burgers" }];
    const { h, ifood, items, during } = await mount({ host, held: [] });
    if (rowThere) stored(h, { hostCategoryId: "hc-1", name: "Burgers" });
    during.itemsRead = async () => {
      host[0] = { id: "hc-1", name: "Lanches" };
      items["p-1"] = LANCHES;
      await ask(h);
      await run(h);
      h.clock.at = new Date(NOW.getTime() + 1000);
    };

    expect(await publish(h)).toMatchObject({ kind: "done" });
    expect(ifood.merchants[MERCHANT]).toMatchObject([{ name: "Burgers" }]);
    expect(asks(h)).toHaveLength(2);

    expect(await run(h)).toEqual({ kind: "done", renamed: 1 });
    expect(ifood.merchants[MERCHANT]).toMatchObject([{ name: "Lanches" }]);
    expect(ifood.posts()).toHaveLength(1);
    expect(await changes(h)).toEqual([]);
  });

  it("asks once while the ask is still in the queue", async () => {
    const host = [{ id: "hc-1", name: "Lanches" }];
    const { h, items } = await mount({ host, held: [{ id: "cat-1", name: "Burgers" }] });
    items["p-1"] = LANCHES;
    stored(h, { hostCategoryId: "hc-1", name: "Burgers", externalId: "cat-1" });

    await publish(h);
    h.clock.at = new Date(NOW.getTime() + 1000);
    await publish(h);

    expect(asks(h)).toHaveLength(1);
  });

  it("is published all the same when the host's categories cannot be read", async () => {
    const host = { list: () => Promise.reject(new Error("the host is down")) };
    const { h, items } = await mount({ host: [], held: [{ id: "cat-1", name: "Burgers" }], options: { categories: host } });
    items["p-1"] = LANCHES;
    stored(h, { hostCategoryId: "hc-1", name: "Burgers", externalId: "cat-1" });

    expect(await publish(h)).toEqual({ kind: "done", action: "publish" });
    expect(asks(h)).toEqual([]);
  });
});

describe("a rename nobody asked iFood for", () => {
  /** Published as "Burgers", then renamed with no ask that could reach iFood. */
  async function renamedUnasked(answer?: Answer) {
    const host = [{ id: "hc-1", name: "Burgers" }];
    const mounted = await mount({ host, held: [{ id: "cat-1", name: "Burgers" }], answer });
    stored(mounted.h, { hostCategoryId: "hc-1", name: "Burgers", externalId: "cat-1" });
    await publish(mounted.h);
    const renameInStore = () => {
      host[0] = { id: "hc-1", name: "Lanches" };
      mounted.items["p-1"] = LANCHES;
    };
    return { ...mounted, renameInStore };
  }

  it("shows in the item's list, and the next publish asks for it", async () => {
    const { h, ifood, renameInStore } = await renamedUnasked();
    renameInStore();
    expect(await changes(h)).toEqual([{ kind: "category", from: "Burgers", to: "Lanches" }]);

    await publish(h);
    expect(await changes(h)).toEqual([]);
    expect(await run(h)).toEqual({ kind: "done", renamed: 1 });

    expect(ifood.merchants[MERCHANT]).toEqual([{ id: "cat-1", name: "Lanches" }]);
    expect(await changes(h)).toEqual([]);
  });

  it("is asked for when the connection is switched on again", async () => {
    const { h, ifood, renameInStore } = await renamedUnasked();
    await save(h, false);
    renameInStore();
    expect(await ask(h)).toEqual({ marketplaces: [] });
    expect(await changes(h)).toEqual([{ kind: "category", from: "Burgers", to: "Lanches" }]);

    await save(h, true);

    expect(await run(h)).toEqual({ kind: "done", renamed: 1 });
    expect(ifood.merchants[MERCHANT]).toEqual([{ id: "cat-1", name: "Lanches" }]);
  });

  it("is asked for when the connection gets its merchant", async () => {
    const { h, ifood, renameInStore } = await renamedUnasked();
    h.memory.tables.marketplaceIntegration.rows[0]!.externalMerchantId = null;
    renameInStore();
    expect(await ask(h)).toEqual({ marketplaces: [{ provider: "IFOOD", outcome: "not-connected" }] });
    expect(await changes(h)).toEqual([{ kind: "category", from: "Burgers", to: "Lanches" }]);

    await save(h, true);

    expect(await run(h)).toEqual({ kind: "done", renamed: 1 });
    expect(ifood.merchants[MERCHANT]).toEqual([{ id: "cat-1", name: "Lanches" }]);
  });

  it("is asked for when a bulk save switches the connection on, and not while it stays off", async () => {
    const { h, ifood, renameInStore } = await renamedUnasked();
    await save(h, false);
    renameInStore();
    const bulk = (operation: "archive" | "unarchive") =>
      h.engine.upsertIntegrations({ clientId: TENANT, actorId: null, rows: [{ provider: "IFOOD", operation, reason: "seasonal" }] });
    await bulk("archive");
    await bulk("unarchive");
    expect(asks(h)).toEqual([]);

    await h.engine.upsertIntegrations({ clientId: TENANT, actorId: null, rows: [{ provider: "IFOOD", enabled: true }] });

    expect(await run(h)).toEqual({ kind: "done", renamed: 1 });
    expect(ifood.merchants[MERCHANT]).toEqual([{ id: "cat-1", name: "Lanches" }]);
  });

  it("is not asked for by a save that finds every name in place", async () => {
    const { h } = await renamedUnasked();
    await save(h, false);
    await save(h, true);
    expect(asks(h)).toEqual([]);
  });

  it("shows again once iFood refused it, also after a publish, and stays FAILED", async () => {
    const { h, renameInStore } = await renamedUnasked((request) =>
      request.method === "PATCH" && request.url.includes("/categories/") ? { status: 400, body: '{"message":"no"}' } : null,
    );
    renameInStore();
    await ask(h);
    expect(await changes(h)).toEqual([]);

    expect(await run(h)).toEqual({ kind: "failed", code: "REFUSED" });
    expect(await changes(h)).toEqual([{ kind: "category", from: "Burgers", to: "Lanches" }]);

    h.clock.at = new Date(NOW.getTime() + 1000);
    await publish(h);
    await run(h);
    expect(await stateOf(h)).toMatchObject({ state: "FAILED", failureCode: "REFUSED" });
    expect(await changes(h)).toEqual([{ kind: "category", from: "Burgers", to: "Lanches" }]);
  });
});

describe("a category renamed back to the name its items were sent under", () => {
  type Store = Awaited<ReturnType<typeof synced>>;
  type Fate = "refused" | "lost" | "taken, answer lost" | null;

  /** Published as "Burgers"; `fate` is what becomes of every rename from now on. */
  async function synced() {
    const host = [{ id: "hc-1", name: "Burgers" }];
    const fate: { is: Fate } = { is: null };
    const mounted = await mount({
      host,
      held: [{ id: "cat-1", name: "Burgers" }],
      answer: (request) => {
        if (request.method !== "PATCH" || !request.url.includes("/categories/") || fate.is === null) return null;
        if (fate.is === "refused") return { status: 400, body: '{"message":"no"}' };
        if (fate.is === "taken, answer lost") mounted.ifood.merchants[MERCHANT]![0]!.name = (JSON.parse(request.body!) as { name: string }).name;
        throw new Error("timeout");
      },
    });
    stored(mounted.h, { hostCategoryId: "hc-1", name: "Burgers", externalId: "cat-1" });
    await publish(mounted.h);
    const nameInStore = (name: string) => {
      mounted.h.clock.at = new Date(mounted.h.clock.at.getTime() + 60_000);
      host[0] = { id: "hc-1", name };
      mounted.items["p-1"] = { ...mounted.items["p-1"]!, categoryName: name };
    };
    return { ...mounted, fate, nameInStore };
  }

  /** Renames it and lets the sync run; an ask with no answer is given up a day later. */
  async function renameTo({ h, fate, nameInStore }: Store, name: string, is: Fate) {
    fate.is = is;
    nameInStore(name);
    await ask(h);
    await run(h);
    h.clock.at = new Date(h.clock.at.getTime() + 25 * 60 * 60_000);
    await h.engine.sweepOutbound();
    fate.is = null;
  }

  const FROM_LANCHES = { kind: "category", from: "Lanches", to: "Burgers" };

  it.each<[string, (store: Store) => Promise<unknown>, object]>([
    ["iFood refused", (store) => renameTo(store, "Burgers", "refused"), FROM_LANCHES],
    ["iFood never answered", (store) => renameTo(store, "Burgers", "lost"), FROM_LANCHES],
    ["nobody asked for", async ({ nameInStore }) => nameInStore("Burgers"), FROM_LANCHES],
    [
      "made with the connection off",
      async ({ h, nameInStore }) => {
        await save(h, false);
        nameInStore("Burgers");
        await ask(h);
        // On again by another path than a save, so nothing asks before the publish.
        h.memory.tables.marketplaceIntegration.rows[0]!.enabled = true;
      },
      FROM_LANCHES,
    ],
    [
      "nobody asked for, after a rename iFood took without answering",
      async (store) => {
        await renameTo(store, "Lanches 2", "taken, answer lost");
        // The row's name is the store's again, and still nobody's word.
        store.nameInStore("Lanches");
      },
      { kind: "category", from: "", to: "Lanches" },
    ],
  ])("is still to send when the rename back is one %s, and the next publish repairs it", async (_label, back, change) => {
    const store = await synced();
    const { h, ifood, items } = store;
    await renameTo(store, "Lanches", null);
    expect(await changes(h)).toEqual([]);

    await back(store);

    expect(await changes(h)).toEqual([change]);
    items["p-1"] = { ...items["p-1"]!, priceCents: 2600 };
    const before = ifood.http.requests.length;
    expect(await publish(h)).toMatchObject({ kind: "done" });
    const sent = ifood.http.requests.slice(before).filter(({ url }) => url.includes("/items"));
    expect(sent.map(({ method, url }) => `${method} ${url.split("/").at(-1)}`)).toEqual(["PUT items", "PATCH price"]);
    expect(await changes(h)).toEqual([]);
    expect(await run(h)).toEqual({ kind: "done", renamed: 1 });
    expect(ifood.merchants[MERCHANT]).toEqual([{ id: "cat-1", name: items["p-1"]!.categoryName }]);
    expect(await changes(h)).toEqual([]);
  });

  it.each<[string, (store: Store) => Promise<unknown>]>([
    ["refused", (store) => renameTo(store, "Burgers", "refused")],
    ["unanswered for a day", (store) => renameTo(store, "Burgers", "lost")],
    [
      "made with the connection off",
      async ({ h, nameInStore }) => {
        await save(h, false);
        nameInStore("Burgers");
        await ask(h);
      },
    ],
  ])("is still to send for the items an older release sent, with no category id kept, when the rename back is %s", async (_label, back) => {
    const store = await synced();
    const { h, items } = store;
    items["p-2"] = { ...BURGER };
    await publish(h, "p-2");
    const kept = h.memory.tables.marketplaceCataloguePublication.rows as { sentItem: { categoryId?: string } }[];
    for (const { sentItem } of kept) delete sentItem.categoryId;
    // One of them is sent again by this release, for its price; the other never is.
    items["p-1"] = { ...items["p-1"]!, priceCents: 2600 };
    store.nameInStore("Burgers");
    await publish(h);
    const nameItems = (categoryName: string) => {
      items["p-2"] = { ...items["p-2"]!, categoryName };
    };

    nameItems("Lanches");
    await renameTo(store, "Lanches", null);
    nameItems("Burgers");
    await back(store);

    const listed = await h.engine.catalogueChanges({ clientId: TENANT, productIds: ["p-1", "p-2"] });
    expect(listed.map((item) => item.changes)).toEqual([[FROM_LANCHES], [FROM_LANCHES]]);
  });

  it("is not asked for by a save that changes nothing of a connection already on", async () => {
    const store = await synced();
    await renameTo(store, "Lanches", "refused");
    const before = asks(store.h).length;

    for (const seconds of [1, 2, 3]) {
      store.h.clock.at = new Date(store.h.clock.at.getTime() + seconds * 1000);
      await save(store.h, true);
    }

    expect(asks(store.h)).toHaveLength(before);
  });
});

describe("a category whose id was dropped while the sync was on its way to it", () => {
  it("is not renamed by the id that was read: the job retries", async () => {
    const { h, ifood } = await mount({
      host: [{ id: "hc-1", name: "Lanches" }, { id: "hc-2", name: "Bebidas" }],
      held: [{ id: "cat-1", name: "Burgers" }, { id: "cat-2", name: "Drinks" }],
      answer: (request) => {
        // A publish finds the second category gone while the first is renamed.
        if (request.method === "PATCH") categoryRows(h)[1]!.externalId = null;
        return null;
      },
    });
    stored(h, { hostCategoryId: "hc-1", name: "Burgers", externalId: "cat-1" });
    stored(h, { hostCategoryId: "hc-2", name: "Drinks", externalId: "cat-2" });
    await ask(h);

    await expect(run(h, FIRST)).rejects.toThrow('"Drinks" changed meanwhile');
    expect(ifood.patches()).toHaveLength(1);

    expect(await run(h, LAST)).toEqual({ kind: "done", renamed: 0 });
  });
});

describe("a category stored by name, from before the host stated ids", () => {
  it("is adopted by the host category of that name: no second one on iFood", async () => {
    const { h, ifood } = await mount({ host: [{ id: "hc-1", name: "Burgers" }], held: [{ id: "cat-1", name: "Burgers" }] });
    stored(h, { hostCategoryId: null, name: "Burgers", externalId: "cat-1" });

    await publish(h);

    expect(ifood.posts()).toEqual([]);
    expect(categoryRows(h)[1]).toMatchObject({ hostCategoryId: "hc-1", externalId: "cat-1" });
  });

  it("is adopted once: a second host category of the same name gets its own", async () => {
    const items = { "p-1": BURGER, "p-2": { ...BURGER, hostCategoryId: "hc-2" } };
    const host = [{ id: "hc-1", name: "Burgers" }, { id: "hc-2", name: "Burgers" }];
    const { h, ifood } = await mount({ host, held: [{ id: "cat-1", name: "Burgers" }], items });
    stored(h, { hostCategoryId: null, name: "Burgers", externalId: "cat-1" });

    await publish(h, "p-1");
    h.clock.at = new Date(NOW.getTime() + 1000);
    await publish(h, "p-2");

    expect(ifood.posts()).toHaveLength(1);
    expect(categoryRows(h).slice(1).map(({ externalId }) => externalId)).toEqual(["cat-1", "cat-created-2"]);
  });

  it("is not adopted under a name another category has now", async () => {
    // hc-1 held the legacy category as "Burgers" and is "Lanches" here; hc-2 is a new "Burgers".
    const { h, ifood } = await mount({
      host: [{ id: "hc-1", name: "Lanches" }, { id: "hc-2", name: "Burgers" }],
      held: [{ id: "cat-1", name: "Burgers" }],
      items: { "p-1": { ...BURGER, hostCategoryId: "hc-2" } },
    });
    stored(h, { hostCategoryId: null, name: "Burgers", externalId: "cat-1" });
    stored(h, { hostCategoryId: "hc-1", name: "Burgers", externalId: "cat-1" });

    await publish(h);

    expect(ifood.posts()).toHaveLength(1);
    expect(categoryRows(h)[2]).toMatchObject({ hostCategoryId: "hc-2", externalId: "cat-created-2" });
  });
});

describe("the sweep's give-up", () => {
  it("tells the screen: the ask is FAILED without a call", async () => {
    const { h } = await mount({ host: [{ id: "hc-1", name: "Lanches" }], held: [{ id: "cat-1", name: "Burgers" }] });
    stored(h, { hostCategoryId: "hc-1", name: "Burgers", externalId: "cat-1" });
    await ask(h);
    const before = h.published.length;
    h.clock.at = new Date(NOW.getTime() + 25 * 60 * 60_000);

    await h.engine.sweepOutbound();

    expect(await stateOf(h)).toMatchObject({ state: "FAILED", failureCode: "UNANSWERED" });
    expect(h.published.slice(before)).toEqual([TENANT]);
  });
});
