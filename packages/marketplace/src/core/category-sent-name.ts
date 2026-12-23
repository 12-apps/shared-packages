import type { CatalogueItem, CatalogueSentItem } from "./catalogue-port";
import type { CatalogueRow } from "./catalogue-store";
import { isConfirmedAs, type StoredCategory } from "./category-behind";
import { categorySyncHost, renamesInPlace, type CategorySyncHost } from "./category-updates";
import type { EngineContext } from "./ports";

/**
 * The publications, each one's last sent category under the name the host has
 * now when it is still the SAME category there (FUT-7684): the item went into
 * the id stored for its host category, so a rename is the sync's to bring over
 * and leaves the item nothing to send. The "n changes" a store reads and the
 * publish job's own plan both compare what this answers.
 *
 * Only while the sync has that rename: the marketplace answered to the new
 * name, or an ask is owed. A rename nobody asked for (the connection was off,
 * the marketplace refused it) keeps the change, as does an item moved to
 * another category and one whose last send kept no category id. The category
 * rows are read only when some category's name differs, and the asks only when
 * one of those is not the marketplace's yet.
 */
export async function underCurrentCategoryNames(
  ctx: EngineContext,
  clientId: string,
  rows: readonly CatalogueRow[],
  items: ReadonlyMap<string, CatalogueItem>,
): Promise<readonly CatalogueRow[]> {
  const db = await ctx.ports.db();
  const renamed = rows.filter((row) => {
    const item = items.get(row.productId);
    const differs = item?.hostCategoryId && row.sentItem?.categoryId && row.sentItem.categoryName !== item.categoryName;
    return differs && renamesInPlace(ctx, db, row.provider);
  });
  const host = renamed.length > 0 ? categorySyncHost(ctx, db) : null;
  if (!host) return rows;
  const same = await sameCategories(host, clientId, renamed, items);
  const isThere = (row: CatalogueRow) => isConfirmedAs(same.get(row)!, items.get(row.productId)!.categoryName.trim());
  const asked = [...same.keys()].every(isThere) ? new Set<string>() : await askedProviders(host, clientId);
  return rows.map((row) => {
    if (!row.sentItem || !same.has(row) || !(isThere(row) || asked.has(row.provider))) return row;
    return { ...row, sentItem: { ...row.sentItem, categoryName: items.get(row.productId)!.categoryName } };
  });
}

/** The publications whose item is still in the category it was last sent into, each with that category's row. */
async function sameCategories(
  host: CategorySyncHost,
  clientId: string,
  renamed: readonly CatalogueRow[],
  items: ReadonlyMap<string, CatalogueItem>,
): Promise<Map<CatalogueRow, CategoryName>> {
  const hostIdOf = (row: CatalogueRow) => items.get(row.productId)?.hostCategoryId;
  const stored = (await host.rows.findMany({
    where: { clientId, hostCategoryId: { in: [...new Set(renamed.map(hostIdOf))] } },
    select: { provider: true, hostCategoryId: true, externalId: true, name: true, renameSentAt: true },
  })) as CategoryName[];
  const byKey = new Map(stored.map((category) => [`${category.provider} ${category.hostCategoryId}`, category]));
  return new Map(
    renamed.flatMap((row) => {
      const category = byKey.get(`${row.provider} ${hostIdOf(row)}`);
      return category && category.externalId === row.sentItem?.categoryId ? [[row, category] as const] : [];
    }),
  );
}

type CategoryName = Pick<StoredCategory, "hostCategoryId" | "externalId" | "name" | "renameSentAt"> & { provider: string };

/** The marketplaces an ask is owed on: its run brings every name over. */
async function askedProviders(host: CategorySyncHost, clientId: string): Promise<Set<string>> {
  const asks = (await host.asks.findMany({ where: { clientId, state: "SENDING" }, select: { provider: true } })) as { provider: string }[];
  return new Set(asks.map(({ provider }) => provider));
}

/**
 * What a publish keeps as sent, under the name the marketplace has for the
 * category the item went into, not the one the host has: a rename the
 * marketplace refuses is then still a change to send. `heldAs` is unset where
 * nothing is renamed in place.
 */
export function underHeldCategoryName(sent: CatalogueSentItem, heldAs: string | undefined): CatalogueSentItem {
  return heldAs === undefined || heldAs === sent.categoryName.trim() ? sent : { ...sent, categoryName: heldAs };
}
