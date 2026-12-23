import { describe, expect, it } from "vitest";

import type { CatalogueSentItem } from "../core/catalogue-port";
import { BURGER, ask as askForSync, asks, categoryRows, changes, mount, publish, run, stored } from "./category-sync-fixture";
import { NOW, TENANT, type Harness } from "./harness";

/**
 * FUT-7684: how the item was last sent, against what is stored of its category.
 * The item is in "Burgers" (hc-1, cat-1 on iFood) here. The rule of a cell: the
 * list shows a category change whenever iFood's name for the category the item
 * is in is not known to be the store's, and none when it is or an ask is owed.
 */

const sentAs = (categoryName: string, categoryId?: string) => ({ categoryName, ...(categoryId === undefined ? {} : { categoryId }) });

type RowState = keyof typeof ROWS;

/** The row of the item's category, and how the last ask of the connection ended. */
const ROWS = {
  "no row": {},
  "no iFood id": { row: { name: "Burgers", externalId: null } },
  confirmed: { row: { name: "Burgers" } },
  "asked, no run yet": { row: { name: "Lanches" }, ask: { state: "SENDING" } },
  refused: { row: { name: "Lanches" }, ask: { state: "FAILED", failureCode: "REFUSED" } },
  "never answered": { row: { name: "Lanches", renameSentAt: NOW }, ask: { state: "FAILED", failureCode: "UNANSWERED" } },
  "the store's name, no answer": { row: { name: "Burgers", renameSentAt: NOW }, ask: { state: "FAILED", failureCode: "UNANSWERED" } },
  // The written exception (ADOPTING section 27): it is no host category's row, so the names are compared as sent.
  "a row of no host category": { row: { name: "Burgers", hostCategoryId: null } },
} satisfies Record<string, { row?: object; ask?: object }>;

const everyRow = (from: string | null) => Object.fromEntries(Object.keys(ROWS).map((state) => [state, from])) as Record<RowState, string | null>;

/** What each kind of last send lists, by the state of the row: the change's `from`, null for no change. */
const LAST_SENDS: Record<string, { sent: Partial<CatalogueSentItem> | null; lists: Record<RowState, string | null> }> = {
  "into this category, its id kept": {
    sent: sentAs("Burgers", "cat-1"),
    // With no row nothing was renamed since. A row that let go of cat-1 no longer says what cat-1 is called.
    lists: { ...everyRow(null), "no iFood id": "", refused: "Lanches", "never answered": "Lanches", "the store's name, no answer": "" },
  },
  "under this name, no id kept": {
    sent: sentAs("Burgers"),
    // A row with no iFood id renamed nothing, and an old store must not see its whole menu to send.
    lists: { ...everyRow(null), refused: "Lanches", "never answered": "Lanches", "the store's name, no answer": "" },
  },
  // It may be a move or a rename iFood took: with no id nobody knows which, so it stays to send.
  "under another name, no id kept": { sent: sentAs("Drinks"), lists: everyRow("Drinks") },
  "into another category": { sent: sentAs("Drinks", "cat-2"), lists: everyRow("Drinks") },
  "into another category that had this name": { sent: sentAs("Burgers", "cat-2"), lists: everyRow("Drinks") },
  // Older than what a publish keeps: only prices are compared.
  "with nothing kept": { sent: null, lists: everyRow(null) },
};

const CELLS = Object.entries(LAST_SENDS).flatMap(([send, { sent, lists }]) =>
  (Object.keys(ROWS) as RowState[]).map((state) => ({ send, state, sent, from: lists[state] })),
);

/** The menu published once, then its records put as the cell says; hc-2 is "Drinks" (cat-2). */
async function cellOf(sent: Partial<CatalogueSentItem> | null, state: RowState) {
  const { row, ask }: { row?: object; ask?: object } = ROWS[state];
  const { h, ifood } = await mount({
    host: [{ id: "hc-1", name: "Burgers" }, { id: "hc-2", name: "Drinks" }],
    held: [{ id: "cat-1", name: "Burgers" }, { id: "cat-2", name: "Drinks" }],
  });
  await publish(h);
  sendWas(h, sent);
  categoryRows(h).length = 0;
  stored(h, { hostCategoryId: "hc-2", name: "Drinks", externalId: "cat-2" });
  if (row) stored(h, { hostCategoryId: "hc-1", externalId: "cat-1", ...row });
  if (ask) await h.memory.tables.marketplaceCatalogueCategorySync.create({ data: { clientId: TENANT, provider: "IFOOD", requestedAt: NOW, ...ask } });
  h.clock.at = new Date(NOW.getTime() + 60_000);
  return { h, ifood };
}

function sendWas(h: Harness, sent: Partial<CatalogueSentItem> | null) {
  const publication = h.memory.tables.marketplaceCataloguePublication.rows[0]!;
  const kept = { ...(publication.sentItem as CatalogueSentItem) };
  delete kept.categoryId;
  publication.sentItem = sent && { ...kept, ...sent };
}

const listed = (from: string | null) => (from === null ? [] : [{ kind: "category", from, to: "Burgers" }]);

describe("the category change of an item", () => {
  it.each(CELLS)("last sent $send, its category $state: from $from", async ({ sent, state, from }) => {
    const { h } = await cellOf(sent, state);

    expect(await changes(h)).toEqual(listed(from));
  });

  it.each(CELLS.filter(({ from }) => from !== null))("last sent $send, its category $state: one publish repairs it", async ({ sent, state }) => {
    const { h } = await cellOf(sent, state);

    expect(await publish(h)).toMatchObject({ kind: "done" });
    if (asks(h).length > 0) await run(h);

    expect(await changes(h)).toEqual([]);
  });

  it("is none when the other category it went into has this very name on iFood", async () => {
    const { h } = await cellOf(sentAs("Burgers", "cat-2"), "confirmed");
    Object.assign(categoryRows(h)[0]!, { name: "Burgers" });

    expect(await changes(h)).toEqual([]);
  });

  it("is from a name not known when no row holds the category it went into", async () => {
    const { h } = await cellOf(sentAs("Burgers", "cat-gone"), "confirmed");

    expect(await changes(h)).toEqual(listed(""));
  });

  // The sync writes no id on an item when the name does not say for certain which category it went into.
  it.each([
    ["the row was written at the instant of the store's first ask", { updatedAt: new Date(NOW.getTime() + 2 * 3_600_000) }],
    ["the row's name is not confirmed", { renameSentAt: NOW }],
    ["an older category has the name too", { createdAt: NOW }, { hostCategoryId: "hc-9", name: "Burgers", externalId: "cat-9", createdAt: new Date(0) }],
  ])("is still the one main shows after a rename, with no id kept, when %s", async (_why, row, other?: Record<string, unknown>) => {
    const items = { "p-1": { ...BURGER } };
    const host = [{ id: "hc-1", name: "Burgers" }];
    const { h } = await mount({ host, items, held: [{ id: "cat-1", name: "Burgers" }] });
    await publish(h);
    sendWas(h, sentAs("Burgers"));
    Object.assign(categoryRows(h)[0]!, row);
    if (other) stored(h, other);
    h.clock.at = new Date(NOW.getTime() + 2 * 3_600_000);

    host[0] = { id: "hc-1", name: "Lanches" };
    items["p-1"].categoryName = "Lanches";
    await askForSync(h);
    expect(await run(h)).toEqual({ kind: "done", renamed: 1 });

    expect(await changes(h)).toEqual([{ kind: "category", from: "Burgers", to: "Lanches" }]);
    expect(await publish(h)).toMatchObject({ kind: "done" });
    expect(await changes(h)).toEqual([]);
  });
});
