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

/** The rows of one connection, and when its names were first asked for: null when that is not known. */
export interface StoredNames {
  stored: readonly StoredCategory[];
  firstAskedAt: Date | null;
}

/**
 * Whether an item sent under this row's name went into this row's category.
 * Only when the row was last written before the connection's FIRST ask: until
 * then a category was found by its name, and every rename of the sync comes
 * after it. A row written since may have taken a name such a rename freed, and
 * an item sent under that name is then in another category, even one whose row
 * is gone. Not when an older row has the name too. Two dates of the app's
 * clock: the same instant is not before.
 */
function namesItsItems(row: StoredCategory, { stored, firstAskedAt }: StoredNames): boolean {
  if (row.renameSentAt || !firstAskedAt || row.updatedAt >= firstAskedAt) return false;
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
  names: StoredNames,
): Promise<boolean> {
  const table = namesItsItems(row, names) ? await catalogueTable(ctx) : null;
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
