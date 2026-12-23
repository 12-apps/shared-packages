import { claimIsLive } from "./catalogue-category";
import { catalogueTable, type CatalogueRow } from "./catalogue-store";
import type { StoredCategory } from "./category-behind";
import type { EngineContext } from "./ports";
import type { MarketplaceProvider } from "./types";

/**
 * The items last sent before the engine kept category ids (FUT-7680), given
 * the id of the category they are in just before the sync first renames it
 * (FUT-7684). Until then its name says which one they went into; once it is
 * renamed, another category may take that name, and an item with no id would
 * read as being in that one.
 */

/** Writes at a time: each item keeps its own words, so there is one write per item. */
const AT_ONCE = 25;

type Sent = Pick<CatalogueRow, "id" | "status" | "requestedAt" | "sentItem">;

/**
 * Whether an item sent under this row's name went into this row's category.
 * Not when the row was written since the publish that created it: it may have
 * taken the name in a rename, and what an older release sent under that name is
 * then in another category. Not when an older row has the name too.
 */
function namesItsItems(row: StoredCategory, stored: readonly StoredCategory[]): boolean {
  if (row.renameSentAt || !claimIsLive(row.createdAt, row.updatedAt)) return false;
  return !stored.some((other) => other.id !== row.id && other.name === row.name && other.createdAt <= row.createdAt);
}

/**
 * Give the row's marketplace id to every publication sent under its name with
 * none kept, and nothing else of what was sent. False when the rename has to
 * wait: a publish on its way holds the item as it was, and would write it back
 * with no id. One asked for longer ago than a creation's claim is waited for
 * no more: the publish died, or its next attempt reads the item again. Safe to
 * run twice: an item that has an id is left alone.
 */
export async function keepCategoryIds(
  ctx: EngineContext,
  { clientId, provider }: { clientId: string; provider: MarketplaceProvider },
  row: StoredCategory,
  stored: readonly StoredCategory[],
): Promise<boolean> {
  const table = namesItsItems(row, stored) ? await catalogueTable(ctx) : null;
  if (!table) return true;
  const sent = (await table.findMany({
    where: { clientId, provider, publishedAt: { not: null } },
    select: { id: true, status: true, requestedAt: true, sentItem: true },
  })) as Sent[];
  const idless = sent.flatMap(({ id, status, requestedAt, sentItem }) =>
    sentItem && sentItem.categoryId === undefined && sentItem.categoryName.trim() === row.name ? [{ asRead: { id, status, requestedAt }, sentItem }] : [],
  );
  const now = ctx.ports.clock.now();
  if (idless.some(({ asRead }) => asRead.status === "PUBLISHING" && claimIsLive(asRead.requestedAt, now))) return false;
  for (let from = 0; from < idless.length; from += AT_ONCE) {
    // Only while no newer ask replaced the one read: a publish that landed since has said more than this.
    const written = await Promise.all(
      idless.slice(from, from + AT_ONCE).map(({ asRead, sentItem }) => table.updateMany({ where: asRead, data: { sentItem: { ...sentItem, categoryId: row.externalId } } })),
    );
    if (written.some(({ count }) => count === 0)) return false;
  }
  return true;
}
