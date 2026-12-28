import { describe, expect, it } from "vitest";

import type { CatalogueItem, CatalogueSentItem } from "../core/catalogue-port";
import { BURGER, MERCHANT, ask, categoryRows, mount, publish, run } from "./category-sync-fixture";
import { TENANT } from "./harness";

/**
 * FUT-7684, round 5: an item last sent before category ids were kept. Nobody
 * knows for certain which iFood category it is in, so the sync writes nothing
 * on it, and what a host with no `categories` port lists is listed with it too.
 */

const MINUTE = 60_000;
const PORTS = ["with no port", "with the port"] as const;
const category = (from: string, to: string) => ({ kind: "category", from, to });

/** "p-1" and "p-2" published in "A" (cat-1), "p-2" with no id kept. */
async function open(port: (typeof PORTS)[number]) {
  const bound = port === "with the port";
  const items: Record<string, CatalogueItem> = { "p-1": { ...BURGER, categoryName: "A" }, "p-2": { ...BURGER, categoryName: "A" } };
  const host = [{ id: "hc-1", name: "A" }];
  /** The iFood category each item is in, by the last `PUT /items`. */
  const isIn: Record<string, string> = {};
  const { h, ifood } = await mount({
    host,
    items,
    held: [{ id: "cat-1", name: "A" }],
    options: bound ? {} : { categories: undefined },
    answer: ({ method, url, body }) => {
      if (method !== "PUT" || !url.endsWith("/items")) return null;
      const { item } = JSON.parse(body!) as { item: { categoryId: string; externalCode: string } };
      isIn[item.externalCode] = item.categoryId;
      return null;
    },
  });
  for (const productId of ["p-1", "p-2"]) await publish(h, productId);
  const sent = () => (h.memory.tables.marketplaceCataloguePublication.rows as { productId: string; sentItem: CatalogueSentItem }[]).find(({ productId }) => productId === "p-2")!.sentItem;
  delete sent().categoryId;
  const tick = (ms = 10 * MINUTE) => {
    h.clock.at = new Date(h.clock.at.getTime() + ms);
  };
  /** The host saves its categories: with the port bound it asks, and the sync runs `later` ms after on that server's clock. */
  const save = async (later = 0) => {
    if (!bound) return;
    await ask(h);
    tick(later);
    await run(h);
  };
  const nameIt = async (id: string, name: string, later = 0) => {
    tick();
    host.find((entry) => entry.id === id)!.name = name;
    for (const item of Object.values(items)) if (item.hostCategoryId === id) item.categoryName = name;
    await save(later);
  };
  const listed = async () => (await h.engine.catalogueChanges({ clientId: TENANT, productIds: ["p-2"] }))[0]?.changes;
  /** The store makes the category, with one item in it. */
  const addCategory = (id: string, name: string, productId: string) => {
    host.push({ id, name });
    items[productId] = { ...BURGER, categoryName: name, hostCategoryId: id };
  };
  /** The store deletes its first category: the host's foreign key takes the row with it. */
  const deleteFirst = () => {
    const [gone] = host.splice(0, 1);
    const rows = categoryRows(h);
    rows.splice(rows.findIndex(({ hostCategoryId }) => hostCategoryId === gone!.id), 1);
  };
  return { h, ifood, host, items, addCategory, deleteFirst, isIn, sent, tick, save, nameIt, listed };
}

describe.each(PORTS)("an item sent with no category id, on a host %s", (port) => {
  it("is listed after a rename when its category was deleted on the portal and made again by another item's publish, and its next publish puts it back", async () => {
    const { h, ifood, items, isIn, sent, tick, nameIt, listed } = await open(port);
    tick();
    ifood.merchants[MERCHANT]!.splice(0, 1, { id: "cat-x", name: "Other" });
    items["p-1"]!.priceCents += 100;
    await publish(h, "p-1");
    const made = categoryRows(h)[0]!.externalId;
    expect(made).not.toBe("cat-1");

    await nameIt("hc-1", "B");
    expect(await listed()).toEqual([category("A", "B")]);
    expect(sent().categoryId).toBeUndefined();

    items["p-2"]!.priceCents += 100;
    await publish(h, "p-2");
    expect(isIn["p-2"]).toBe(categoryRows(h).find(({ name }) => name === "B")!.externalId);
    expect(await listed()).toEqual([]);
  });

  it("is listed after a rename when its category was renamed with nobody asking, deleted, and a new one had its name", async () => {
    const { h, host, items, addCategory, deleteFirst, tick, save, nameIt, listed, sent } = await open(port);
    tick();
    host[0]!.name = "B";
    for (const productId of ["p-1", "p-2"]) items[productId]!.categoryName = "B";
    addCategory("hc-3", "A", "p-3");
    await publish(h, "p-3");
    tick();
    deleteFirst();
    for (const productId of ["p-1", "p-2"]) Object.assign(items[productId]!, { categoryName: "A", hostCategoryId: "hc-3" });
    await save();

    await nameIt("hc-3", "C");

    expect(await listed()).toEqual([category("A", "C")]);
    expect(sent().categoryId).toBeUndefined();
  });

  it.each([0, 500, 2000])("is listed after a rename when an older release left it behind and the first sync ran on a clock %i ms late", async (behind) => {
    const { h, ifood, host, items, addCategory, tick, nameIt, listed, sent } = await open(port);
    // An older release renamed "A" to "D": a second category on the same row, "p-2" left in cat-1.
    tick();
    ifood.merchants[MERCHANT]!.push({ id: "cat-6", name: "D" }, { id: "cat-5", name: "E" });
    Object.assign(categoryRows(h)[0]!, { name: "D", externalId: "cat-6" });
    host[0]!.name = "D";
    addCategory("hc-5", "E", "p-1");
    await publish(h, "p-1");

    await nameIt("hc-5", "A", 200 - behind);
    Object.assign(items["p-2"]!, { hostCategoryId: "hc-5", categoryName: "A" });
    await nameIt("hc-5", "F");

    expect(await listed()).toEqual([category("A", "F")]);
    expect(sent().categoryId).toBeUndefined();
  });
});
